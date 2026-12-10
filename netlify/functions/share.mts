import type { Config, Context } from '@netlify/functions'
import { sharePayload } from '../../src/lib/contract'
import { getDb } from '../lib/db'
import { fail, json, parseJson, refuseTokens } from '../lib/http'
import { createShare, readShare, shareExists, ShareRefused } from '../lib/services'

const ID = /^[A-Za-z0-9]{10}$/

export default async (req: Request, context: Context): Promise<Response> => {
  const db = getDb()
  if (req.method === 'HEAD') {
    const id = context.params.id ?? ''
    if (!ID.test(id)) return new Response(null, { status: 404 })
    if (!db) return new Response(null, { status: 503 })
    try {
      return new Response(null, { status: (await shareExists(db, id)) ? 200 : 404 })
    } catch {
      return new Response(null, { status: 503 })
    }
  }
  if (req.method === 'GET') {
    const refused = refuseTokens(req)
    if (refused) return refused
    const id = context.params.id ?? ''
    if (!ID.test(id)) return fail('not_found', 404)
    if (!db) return fail('unavailable', 503)
    try {
      const payload = await readShare(db, id)
      return payload ? json(payload, 200, { 'cache-control': 'public, max-age=60' }) : fail('not_found', 404)
    } catch (error: unknown) {
      console.error('share_read_failed', error instanceof Error ? error.message : 'unknown')
      return fail('unavailable', 503, 'The record did not load.')
    }
  }
  const parsed = await parseJson(req, sharePayload)
  if (!parsed.ok) return parsed.response
  if (!db) return fail('unavailable', 503, 'Sharing needs the database.')
  try {
    return json({ id: await createShare(db, parsed.value) }, 201)
  } catch (error: unknown) {
    if (error instanceof ShareRefused) return fail('unavailable', 503, 'Annales is not taking new records right now.')
    console.error('share_failed', error instanceof Error ? error.message : 'unknown')
    return fail('unavailable', 503, 'The record was not saved.')
  }
}

export const config: Config = {
  path: ['/api/share', '/api/share/:id'],
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] },
}
