import type { Config } from '@netlify/functions'
import type { HealthResponse } from '../../src/lib/contract'
import { getDb } from '../lib/db'
import { fail, json } from '../lib/http'
import { canSpend, ceilingMicroUsd, spentMicroUsd } from '../lib/ledger'
import { cohortSize } from '../lib/services'

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail('method_not_allowed', 405)
  const ceiling = ceilingMicroUsd()
  const db = getDb()
  if (!db) return json({ ok: true, mode: 'no-database', aiSpentMicroUsd: null, aiCeilingMicroUsd: ceiling, cohortN: null } satisfies HealthResponse)
  try {
    const [spent, n, open] = await Promise.all([spentMicroUsd(db), cohortSize(db, new Date().getUTCFullYear()), canSpend(db)])
    // 'ai-paused' also covers the hourly share being used up, not only the total ceiling.
    const mode = !open || !process.env.OPENAI_BASE_URL ? 'ai-paused' : 'full'
    return json({ ok: true, mode, aiSpentMicroUsd: spent, aiCeilingMicroUsd: ceiling, cohortN: n } satisfies HealthResponse, 200, {
      'netlify-cdn-cache-control': 'public, durable, max-age=30',
    })
  } catch {
    return json({ ok: false, mode: 'no-database', aiSpentMicroUsd: null, aiCeilingMicroUsd: ceiling, cohortN: null } satisfies HealthResponse, 503)
  }
}

export const config: Config = {
  path: '/api/health',
  rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ['ip', 'domain'] },
}
