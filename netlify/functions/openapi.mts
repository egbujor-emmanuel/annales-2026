import type { Config } from '@netlify/functions'
import { openApiDocument } from '../lib/openapi'

/** OpenAPI 3.1 for /api/*, generated from the same zod contract the other functions enforce. */
export default (req: Request): Response =>
  new Response(JSON.stringify(openApiDocument(new URL(req.url).origin), null, 2), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  })

export const config: Config = { path: '/api/openapi.json' }
