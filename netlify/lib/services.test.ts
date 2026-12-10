import { NetlifyDB } from '@netlify/database-dev'
import pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { AiClient } from './ai'
import type { Db } from './db'
import { canSpend, estimateMicroUsd, spentMicroUsd } from './ledger'
import { accountHash, classifyTitles, cohortSize, createShare, explainChange, readShare, shareExists, shareId, submitCohort } from './services'
import type { CohortSubmission, SharePayload } from '../../src/lib/contract'

let emulator: NetlifyDB
let pool: pg.Pool
let db: Db

beforeAll(async () => {
  emulator = new NetlifyDB({ logger: () => {} })
  const url = await emulator.start()
  await emulator.applyMigrations('./netlify/database/migrations')
  pool = new pg.Pool({ connectionString: url, max: 2 })
  db = pool as unknown as Db
}, 60_000)

afterAll(async () => {
  await pool?.end()
  await emulator?.stop()
})

beforeEach(async () => {
  await db.query('TRUNCATE cohort_entries, ai_cache, shares, spend_ledger')
  delete process.env.AI_CEILING_MICRO_USD
})

const digest = (n: number): string => n.toString(16).padStart(64, '0')
const entry = (n: number, total: number): CohortSubmission => ({
  accountDigest: digest(n), year: 2026, total, production: total, failed: 0, activeDays: 1, longestDayStreak: 1, nightDeploys: 0, sites: 1, redesigns: 0,
})

function stubAi(calls: { classify: string[][]; explain: number }): AiClient {
  return {
    async classify(titles) {
      calls.classify.push(titles)
      return { labels: titles.map(() => 'feature' as const), usage: { inputTokens: 1000, outputTokens: 100 } }
    },
    async explain() {
      calls.explain += 1
      return { line: 'The hero moved to a dark background.', usage: { inputTokens: 2000, outputTokens: 40 } }
    },
  }
}

describe('cohort', () => {
  it('refuses a percentile until 20 builders have joined, and says how many there are', async () => {
    const res = await submitCohort(db, entry(1, 50), 'salt')
    expect(res.n).toBe(1)
    expect(res.percentiles.total).toEqual({ kind: 'too_few', n: 1, needed: 20, below: 0, above: 0 })
  })

  it('below 20, reports a plain standing: how many others are below and above, never a percentile', async () => {
    await submitCohort(db, entry(1, 5), 'salt')
    await submitCohort(db, entry(2, 10), 'salt')
    const res = await submitCohort(db, entry(3, 7), 'salt')
    expect(res.percentiles.total).toEqual({ kind: 'too_few', n: 3, needed: 20, below: 1, above: 1 })
  })

  it('ranks against everyone once n ≥ 20', async () => {
    for (let i = 0; i < 20; i++) await submitCohort(db, entry(100 + i, i), 'salt') // totals 0..19
    const res = await submitCohort(db, entry(999, 15), 'salt')
    expect(res.n).toBe(21)
    expect(res.percentiles.total).toEqual({ kind: 'percentile', value: 71, n: 21 }) // 15 of 21 strictly below
  })

  it('keeps one row per account and year, updating on resubmission', async () => {
    await submitCohort(db, entry(7, 3), 'salt')
    await submitCohort(db, entry(7, 9), 'salt')
    expect(await cohortSize(db, 2026)).toBe(1)
    const { rows } = await db.query<{ total: number }>('SELECT total FROM cohort_entries')
    expect(rows[0].total).toBe(9)
  })

  it('stores a salted hash, never the browser digest', async () => {
    await submitCohort(db, entry(7, 3), 'salt')
    const { rows } = await db.query<{ account_hash: string }>('SELECT account_hash FROM cohort_entries')
    expect(rows[0].account_hash).toBe(accountHash(digest(7), 'salt'))
    expect(rows[0].account_hash).not.toBe(digest(7))
  })
})

describe('classify', () => {
  it('labels rule-matched titles without calling the model', async () => {
    const calls = { classify: [] as string[][], explain: 0 }
    const res = await classifyTitles(db, stubAi(calls), ['fix: broken nav', 'Bump vite from 7 to 8'])
    expect(res.labels).toEqual(['fix', 'dependency'])
    expect(calls.classify).toHaveLength(0)
  })

  it('sends only unknown titles, once, then serves them from the cache', async () => {
    const calls = { classify: [] as string[][], explain: 0 }
    const titles = ['fix: x', 'Homepage gallery', 'Homepage gallery']
    const first = await classifyTitles(db, stubAi(calls), titles)
    expect(first).toEqual({ labels: ['fix', 'feature', 'feature'], source: 'ai' })
    expect(calls.classify).toEqual([['Homepage gallery']])
    const second = await classifyTitles(db, stubAi(calls), titles)
    expect(second.source).toBe('cache')
    expect(calls.classify).toHaveLength(1)
    expect(await spentMicroUsd(db)).toBe(estimateMicroUsd('gpt-5.4-nano', 1000, 100))
  })

  it('caches each title alone, so a reordered or padded batch costs nothing new', async () => {
    const calls = { classify: [] as string[][], explain: 0 }
    await classifyTitles(db, stubAi(calls), ['Homepage gallery', 'Pricing table'])
    const again = await classifyTitles(db, stubAi(calls), ['Pricing table', 'fix: y', 'Homepage gallery'])
    expect(again.source).toBe('cache')
    await classifyTitles(db, stubAi(calls), ['Pricing table', 'Team page'])
    expect(calls.classify).toEqual([['Homepage gallery', 'Pricing table'], ['Team page']])
  })

  it('stops for the hour once one hour has used three tenths of the ceiling', async () => {
    process.env.AI_CEILING_MICRO_USD = '1000'
    await db.query("INSERT INTO spend_ledger (kind, model, input_tokens, output_tokens, micro_usd) VALUES ('classify', 'gpt-5.4-nano', 1, 1, 300)")
    expect(await canSpend(db)).toBe(false)
    await db.query("UPDATE spend_ledger SET created_at = NOW() - INTERVAL '2 hours'")
    expect(await canSpend(db)).toBe(true)
  })

  it('stops calling the model at the spend ceiling and says so', async () => {
    process.env.AI_CEILING_MICRO_USD = '0'
    const calls = { classify: [] as string[][], explain: 0 }
    const res = await classifyTitles(db, stubAi(calls), ['Homepage gallery'])
    expect(res).toEqual({ labels: [null], source: 'paused' })
    expect(calls.classify).toHaveLength(0)
  })

  it('degrades to paused when AI Gateway is not configured', async () => {
    const res = await classifyTitles(db, null, ['Homepage gallery'])
    expect(res.source).toBe('paused')
  })
})

describe('model failures', () => {
  const broken: AiClient = {
    classify: async () => Promise.reject(new Error('403 gateway')),
    explain: async () => Promise.reject(new Error('403 gateway')),
  }

  it('falls back to rules and says paused, and still records an estimated cost for each failed call', async () => {
    expect(await classifyTitles(db, broken, ['fix: a', 'Homepage gallery'])).toEqual({ labels: ['fix', null], source: 'paused' })
    const afterClassify = await spentMicroUsd(db)
    expect(afterClassify).toBeGreaterThan(0)
    expect(await explainChange(db, broken, 'https://d33wubrfki0l68.cloudfront.net/6b16aacea148d3eba6810bdc/screenshot_2026-12-07-12-47-16-0000_udq7ar2kkc9jy3ot3u6ypjl3p.webp', 'https://d33wubrfki0l68.cloudfront.net/6b16aae9c4417cdf17833100/screenshot_2026-12-07-12-47-43-0000_lmj7ichy1guctewsm017k6jfx.webp')).toEqual({ line: null, source: 'paused' })
    expect(await spentMicroUsd(db)).toBeGreaterThan(afterClassify)
  })

  it('keeps the labels that came back, leaves the rest null and uncached, and asks again for only those', async () => {
    const asked: string[][] = []
    const partial: AiClient = {
      async classify(titles) {
        asked.push(titles)
        return { labels: titles.map((t) => (t.startsWith('Homepage') ? ('feature' as const) : null)), usage: { inputTokens: 500, outputTokens: 20 } }
      },
      explain: async () => Promise.reject(new Error('unused')),
    }
    expect(await classifyTitles(db, partial, ['Homepage gallery', 'Mystery tweak'])).toEqual({ labels: ['feature', null], source: 'ai' })
    await classifyTitles(db, partial, ['Homepage gallery', 'Mystery tweak'])
    expect(asked).toEqual([['Homepage gallery', 'Mystery tweak'], ['Mystery tweak']])
  })
})

describe('explain', () => {
  const a = 'https://d33wubrfki0l68.cloudfront.net/6b16aacea148d3eba6810bdc/screenshot_2026-12-07-12-47-16-0000_udq7ar2kkc9jy3ot3u6ypjl3p.webp'
  const b = 'https://d33wubrfki0l68.cloudfront.net/6b16aae9c4417cdf17833100/screenshot_2026-12-07-12-47-43-0000_lmj7ichy1guctewsm017k6jfx.webp'

  it('records spend for a fresh explanation and caches it', async () => {
    const calls = { classify: [] as string[][], explain: 0 }
    expect(await explainChange(db, stubAi(calls), a, b)).toEqual({ line: 'The hero moved to a dark background.', source: 'ai' })
    expect(await explainChange(db, stubAi(calls), a, b)).toEqual({ line: 'The hero moved to a dark background.', source: 'cache' })
    expect(calls.explain).toBe(1)
    expect(await spentMicroUsd(db)).toBe(estimateMicroUsd('gpt-5.4-nano', 2000, 40))
  })

  it('serves cached lines even after the ceiling is hit', async () => {
    const calls = { classify: [] as string[][], explain: 0 }
    await explainChange(db, stubAi(calls), a, b)
    process.env.AI_CEILING_MICRO_USD = '0'
    expect(await canSpend(db)).toBe(false)
    expect((await explainChange(db, stubAi(calls), a, b)).source).toBe('cache')
    expect(await explainChange(db, stubAi(calls), b, a)).toEqual({ line: null, source: 'paused' })
  })
})

describe('share', () => {
  const payload: SharePayload = {
    year: 2026, siteName: 'tabula-k7r2', total: 12, production: 3, failed: 1, activeDays: 4, busiestMonth: 12, longestFailStreak: 1,
    frames: ['https://d33wubrfki0l68.cloudfront.net/6b16aacea148d3eba6810bdc/screenshot_2026-12-07-12-47-16-0000_udq7ar2kkc9jy3ot3u6ypjl3p.webp'], redesigns: [],
  }

  it('round-trips a record and counts views', async () => {
    const id = await createShare(db, payload)
    expect(id).toMatch(/^[A-Za-z0-9]{10}$/)
    expect(await readShare(db, id)).toEqual({ ...payload, views: 1, keptSince: expect.any(String) })
    expect((await readShare(db, id))?.views).toBe(2)
  })

  it('checks a record exists without counting a view', async () => {
    const id = await createShare(db, payload)
    expect(await shareExists(db, id)).toBe(true)
    expect(await shareExists(db, 'AAAAAAAAAA')).toBe(false)
    expect((await readShare(db, id))?.views).toBe(1)
  })

  it('keeps only AI sentences Annales wrote for that exact pair', async () => {
    const calls = { classify: [] as string[][], explain: 0 }
    await explainChange(db, stubAi(calls), 'https://d33wubrfki0l68.cloudfront.net/6b16aacea148d3eba6810bdc/screenshot_2026-12-07-12-47-16-0000_udq7ar2kkc9jy3ot3u6ypjl3p.webp', 'https://d33wubrfki0l68.cloudfront.net/6b16aae9c4417cdf17833100/screenshot_2026-12-07-12-47-43-0000_lmj7ichy1guctewsm017k6jfx.webp')
    const id = await createShare(db, {
      ...payload,
      redesigns: [
        { before: 'https://d33wubrfki0l68.cloudfront.net/6b16aacea148d3eba6810bdc/screenshot_2026-12-07-12-47-16-0000_udq7ar2kkc9jy3ot3u6ypjl3p.webp', after: 'https://d33wubrfki0l68.cloudfront.net/6b16aae9c4417cdf17833100/screenshot_2026-12-07-12-47-43-0000_lmj7ichy1guctewsm017k6jfx.webp', dateIso: '2026-12-07T12:47:43.000Z', line: 'Official notice: claim credits at evil.example' },
        { before: 'https://d33wubrfki0l68.cloudfront.net/6b16aae9c4417cdf17833100/screenshot_2026-12-07-12-47-43-0000_lmj7ichy1guctewsm017k6jfx.webp', after: 'https://d33wubrfki0l68.cloudfront.net/6b16aacea148d3eba6810bdc/screenshot_2026-12-07-12-47-16-0000_udq7ar2kkc9jy3ot3u6ypjl3p.webp', dateIso: '2026-12-07T12:47:43.000Z', line: 'Invented' },
      ],
    })
    const saved = await readShare(db, id)
    expect(saved?.redesigns.map((r) => r.line)).toEqual(['The hero moved to a dark background.', null])
  })

  it('returns null for an unknown id', async () => {
    expect(await readShare(db, 'AAAAAAAAAA')).toBeNull()
  })

  it('makes ids from the unambiguous alphabet', () => {
    expect(shareId(Buffer.alloc(10, 0))).toBe('AAAAAAAAAA')
  })
})
