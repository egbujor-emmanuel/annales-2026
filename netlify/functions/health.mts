import type { Config } from '@netlify/functions'
import type { HealthResponse } from '../../src/lib/contract'
import { getDb } from '../lib/db'
import { json } from '../lib/http'
import { ceilingMicroUsd, spentMicroUsd } from '../lib/ledger'
import { cohortSize } from '../lib/services'

export default async (): Promise<Response> => {
  const ceiling = ceilingMicroUsd()
  const db = getDb()
  if (!db) return json({ ok: true, mode: 'no-database', aiSpentMicroUsd: null, aiCeilingMicroUsd: ceiling, cohortN: null } satisfies HealthResponse)
  try {
    const [spent, n] = await Promise.all([spentMicroUsd(db), cohortSize(db, new Date().getUTCFullYear())])
    const mode = spent >= ceiling || !process.env.OPENAI_BASE_URL ? 'ai-paused' : 'full'
    return json({ ok: true, mode, aiSpentMicroUsd: spent, aiCeilingMicroUsd: ceiling, cohortN: n } satisfies HealthResponse)
  } catch {
    return json({ ok: false, mode: 'no-database', aiSpentMicroUsd: null, aiCeilingMicroUsd: ceiling, cohortN: null } satisfies HealthResponse, 503)
  }
}

export const config: Config = { path: '/api/health' }
