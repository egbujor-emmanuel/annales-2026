import type { Config } from '@netlify/functions'
import { classifyRequest } from '../../src/lib/contract'
import { gatewayClient } from '../lib/ai'
import { getDb } from '../lib/db'
import { fail, json, parseJson } from '../lib/http'
import { classifyTitles } from '../lib/services'

export default async (req: Request): Promise<Response> => {
  const parsed = await parseJson(req, classifyRequest)
  if (!parsed.ok) return parsed.response
  const db = getDb()
  if (!db) return fail('unavailable', 503, 'Classification needs the database cache.')
  try {
    return json(await classifyTitles(db, gatewayClient(), parsed.value.titles))
  } catch (error: unknown) {
    console.error('classify_failed', error instanceof Error ? error.message : 'unknown')
    return fail('unavailable', 503, 'Classification did not finish.')
  }
}

export const config: Config = {
  path: '/api/classify',
  rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ['ip', 'domain'] },
}
