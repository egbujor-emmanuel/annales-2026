import { createHash, randomBytes } from 'node:crypto'
import { COHORT_METRICS, type CohortMetric, type CohortResponse, type CohortSubmission, type ClassifyResponse, type ExplainResponse, type SharePayload } from '../../src/lib/contract'
import { percentileFromCounts } from '../../src/lib/cohort'
import { preClassify } from '../../src/lib/titles'
import type { TitleLabel } from '../../src/lib/types'
import { MODEL, type AiClient } from './ai'
import { cacheKey, readCache, readCacheMany, writeCache } from './cache'
import type { Db } from './db'
import { canSpend, record } from './ledger'

const COLUMN: Record<CohortMetric, string> = {
  total: 'total',
  production: 'production',
  failed: 'failed',
  activeDays: 'active_days',
  longestDayStreak: 'longest_day_streak',
  nightDeploys: 'night_deploys',
  sites: 'sites',
  redesigns: 'redesigns',
}

/** The browser already hashed the account id; salting again means our table can't be joined to Netlify ids. */
export function accountHash(digest: string, salt: string): string {
  return createHash('sha256').update(`${salt}:${digest}`).digest('hex')
}

export async function submitCohort(db: Db, entry: CohortSubmission, salt: string): Promise<CohortResponse> {
  const hash = accountHash(entry.accountDigest, salt)
  await db.query(
    `INSERT INTO cohort_entries (account_hash, year, total, production, failed, active_days, longest_day_streak, night_deploys, sites, redesigns)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (account_hash, year) DO UPDATE SET
       total = EXCLUDED.total, production = EXCLUDED.production, failed = EXCLUDED.failed,
       active_days = EXCLUDED.active_days, longest_day_streak = EXCLUDED.longest_day_streak,
       night_deploys = EXCLUDED.night_deploys, sites = EXCLUDED.sites, redesigns = EXCLUDED.redesigns,
       updated_at = NOW()`,
    [hash, entry.year, entry.total, entry.production, entry.failed, entry.activeDays, entry.longestDayStreak, entry.nightDeploys, entry.sites, entry.redesigns],
  )
  const filters = COHORT_METRICS.map((m, i) => `COUNT(*) FILTER (WHERE ${COLUMN[m]} < $${i + 2}) AS "${m}"`).join(', ')
  const { rows } = await db.query<Record<string, string | number>>(
    `SELECT COUNT(*) AS n, ${filters} FROM cohort_entries WHERE year = $1`,
    [entry.year, ...COHORT_METRICS.map((m) => entry[m])],
  )
  const row = rows[0] ?? {}
  const n = Number(row.n ?? 0)
  const percentiles = Object.fromEntries(COHORT_METRICS.map((m) => [m, percentileFromCounts(Number(row[m] ?? 0), n)])) as CohortResponse['percentiles']
  return { n, percentiles }
}

export async function cohortSize(db: Db, year: number): Promise<number> {
  const { rows } = await db.query<{ n: string | number }>('SELECT COUNT(*) AS n FROM cohort_entries WHERE year = $1', [year])
  return Number(rows[0]?.n ?? 0)
}

const titleKey = (title: string): string => cacheKey('classify-title', MODEL, title.trim())

/**
 * Deterministic rules label what they can; only the rest goes to the model. Each title is cached on
 * its own, so reordering or padding a batch can't force a paid call for titles already labelled.
 * When the ledger says no, unknown titles fall back to 'other' and the source says 'paused'.
 */
export async function classifyTitles(db: Db, ai: AiClient | null, titles: string[]): Promise<ClassifyResponse> {
  const pre = titles.map((t) => preClassify(t))
  const unknown = [...new Set(titles.filter((_, i) => pre[i] === null).map((t) => t.trim()))].sort()
  if (unknown.length === 0) return { labels: pre as TitleLabel[], source: 'cache' }

  const cached = await readCacheMany<{ label: TitleLabel }>(db, unknown.map(titleKey))
  const byTitle = new Map<string, TitleLabel>()
  for (const t of unknown) {
    const hit = cached.get(titleKey(t))
    if (hit) byTitle.set(t, hit.label)
  }
  const missing = unknown.filter((t) => !byTitle.has(t))
  const label = (t: string, i: number): TitleLabel => pre[i] ?? byTitle.get(t.trim()) ?? 'other'
  if (missing.length === 0) return { labels: titles.map(label), source: 'cache' }

  if (!ai || !(await canSpend(db))) return { labels: titles.map(label), source: 'paused' }
  let result: Awaited<ReturnType<AiClient['classify']>>
  try {
    result = await ai.classify(missing)
  } catch (error: unknown) {
    console.error('classify_ai_failed', error instanceof Error ? error.message : 'unknown')
    return { labels: titles.map(label), source: 'paused' }
  }
  await record(db, 'classify', MODEL, result.usage.inputTokens, result.usage.outputTokens)
  await Promise.all(
    missing.map((t, i) => {
      const l = result.labels[i] ?? 'other'
      byTitle.set(t, l)
      return writeCache(db, titleKey(t), 'classify', { label: l })
    }),
  )
  return { labels: titles.map(label), source: 'ai' }
}

export async function explainChange(db: Db, ai: AiClient | null, before: string, after: string): Promise<ExplainResponse> {
  const key = cacheKey('explain', MODEL, [before, after])
  const cached = await readCache<{ line: string }>(db, key)
  if (cached) return { line: cached.line, source: 'cache' }
  if (!ai || !(await canSpend(db))) return { line: null, source: 'paused' }
  let result: Awaited<ReturnType<AiClient['explain']>>
  try {
    result = await ai.explain(before, after)
  } catch (error: unknown) {
    console.error('explain_ai_failed', error instanceof Error ? error.message : 'unknown')
    return { line: null, source: 'paused' }
  }
  const { line, usage } = result
  await record(db, 'explain', MODEL, usage.inputTokens, usage.outputTokens)
  await writeCache(db, key, 'explain', { line })
  return { line, source: 'ai' }
}

const ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'

export function shareId(bytes: Buffer = randomBytes(10)): string {
  return Array.from(bytes, (b) => ID_ALPHABET[b % ID_ALPHABET.length]).join('')
}

/** Hard cap on stored records, so the table can't be flooded into the credit budget. */
export const MAX_SHARES = 20_000

export class ShareRefused extends Error {}

/**
 * A record may only carry AI sentences Annales itself wrote: each redesign's line is replaced by the
 * cached explanation for that exact pair (or null). Visitors can't publish their own "Written by AI" text.
 */
export async function createShare(db: Db, payload: SharePayload): Promise<string> {
  const { rows } = await db.query<{ n: string | number }>('SELECT COUNT(*) AS n FROM shares')
  if (Number(rows[0]?.n ?? 0) >= MAX_SHARES) throw new ShareRefused('share_cap')
  const keys = payload.redesigns.map((r) => cacheKey('explain', MODEL, [r.before, r.after]))
  const lines = await readCacheMany<{ line: string | null }>(db, keys)
  const safe: SharePayload = { ...payload, redesigns: payload.redesigns.map((r, i) => ({ ...r, line: lines.get(keys[i])?.line ?? null })) }
  const id = shareId()
  await db.query('INSERT INTO shares (id, payload) VALUES ($1, $2)', [id, JSON.stringify(safe)])
  return id
}

export async function readShare(db: Db, id: string): Promise<SharePayload | null> {
  const { rows } = await db.query<{ payload: SharePayload }>('UPDATE shares SET views = views + 1 WHERE id = $1 RETURNING payload', [id])
  return rows[0]?.payload ?? null
}
