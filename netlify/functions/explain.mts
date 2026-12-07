import type { Config } from '@netlify/functions'
import { explainRequest } from '../../src/lib/contract'
import { gatewayClient } from '../lib/ai'
import { getDb } from '../lib/db'
import { fail, json, parseJson } from '../lib/http'
import { explainChange } from '../lib/services'

export default async (req: Request): Promise<Response> => {
  const parsed = await parseJson(req, explainRequest)
  if (!parsed.ok) return parsed.response
  const db = getDb()
  if (!db) return fail('unavailable', 503, 'Explanations need the database cache.')
  try {
    return json(await explainChange(db, gatewayClient(), parsed.value.before, parsed.value.after))
  } catch (error: unknown) {
    console.error('explain_failed', error instanceof Error ? error.message : 'unknown')
    return fail('unavailable', 503, 'The explanation did not finish.')
  }
}

export const config: Config = {
  path: '/api/explain',
  rateLimit: { windowLimit: 12, windowSize: 60, aggregateBy: ['ip', 'domain'] },
}
