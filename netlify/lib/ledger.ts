import type { Db } from './db'

/** USD per million tokens, from Netlify's AI pricing table (read 2026-12-07). */
const PRICES: Record<string, { input: number; output: number }> = {
  'gpt-5.4-nano': { input: 0.2, output: 1.25 },
}
const FALLBACK_PRICE = { input: 1, output: 5 } // deliberately high, so an unknown model trips the breaker early

export const DEFAULT_CEILING_MICRO_USD = 300_000 // $0.30 ≈ 54 Netlify credits

export function ceilingMicroUsd(env: Record<string, string | undefined> = process.env): number {
  const n = Number(env.AI_CEILING_MICRO_USD)
  return Number.isInteger(n) && n >= 0 ? n : DEFAULT_CEILING_MICRO_USD
}

/** Whole micro-dollars, rounded up so the ledger never under-counts. */
export function estimateMicroUsd(model: string, inputTokens: number, outputTokens: number): number {
  const p = PRICES[model] ?? FALLBACK_PRICE
  return Math.ceil(inputTokens * p.input + outputTokens * p.output)
}

export async function spentMicroUsd(db: Db): Promise<number> {
  const { rows } = await db.query<{ total: string | number | null }>('SELECT COALESCE(SUM(micro_usd), 0) AS total FROM spend_ledger')
  return Number(rows[0]?.total ?? 0)
}

/** No single hour may use more than this share of the ceiling, so one burst can't switch AI off for everyone. */
export const HOURLY_SHARE = 0.3

export async function spentLastHourMicroUsd(db: Db): Promise<number> {
  const { rows } = await db.query<{ total: string | number | null }>(
    "SELECT COALESCE(SUM(micro_usd), 0) AS total FROM spend_ledger WHERE created_at > NOW() - INTERVAL '1 hour'",
  )
  return Number(rows[0]?.total ?? 0)
}

export async function canSpend(db: Db, env?: Record<string, string | undefined>): Promise<boolean> {
  const ceiling = ceilingMicroUsd(env)
  const [total, hour] = await Promise.all([spentMicroUsd(db), spentLastHourMicroUsd(db)])
  return total < ceiling && hour < Math.ceil(ceiling * HOURLY_SHARE)
}

export async function record(db: Db, kind: string, model: string, inputTokens: number, outputTokens: number): Promise<number> {
  const micro = estimateMicroUsd(model, inputTokens, outputTokens)
  await db.query('INSERT INTO spend_ledger (kind, model, input_tokens, output_tokens, micro_usd) VALUES ($1, $2, $3, $4, $5)', [
    kind,
    model,
    inputTokens,
    outputTokens,
    micro,
  ])
  return micro
}
