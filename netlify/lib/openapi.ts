import { z } from 'zod'
import {
  classifyRequest,
  classifyResponse,
  cohortResponse,
  cohortSubmission,
  explainRequest,
  explainResponse,
  healthResponse,
  shareCreated,
  sharePayload,
  shareRecord,
} from '../../src/lib/contract'

const schema = (s: z.ZodType): object => z.toJSONSchema(s, { unrepresentable: 'any', io: 'input' })

const apiError = {
  type: 'object',
  required: ['error'],
  properties: {
    error: { type: 'string', enum: ['bad_request', 'token_refused', 'not_found', 'ai_paused', 'unavailable', 'method_not_allowed'] },
    detail: { type: 'string' },
  },
}

const errors = {
  '400': { description: 'Invalid body, or a Netlify token was sent (token_refused)', content: { 'application/json': { schema: apiError } } },
  '413': { description: 'Body over 16 KB', content: { 'application/json': { schema: apiError } } },
  '429': { description: 'Per-IP rate limit' },
}

function post(summary: string, request: z.ZodType, response: z.ZodType, description: string): object {
  return {
    post: {
      summary,
      description,
      requestBody: { required: true, content: { 'application/json': { schema: schema(request) } } },
      responses: { '200': { description: 'OK', content: { 'application/json': { schema: schema(response) } } }, ...errors },
    },
  }
}

/** OpenAPI 3.1 for /api/*, generated from the same zod contract the functions enforce. */
export function openApiDocument(serverUrl: string): object {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Annales API',
      version: '1.0.0',
      description:
        'Functions behind Annales. None of them accepts a Netlify token: requests carrying an Authorization header or a token-shaped body are refused. Netlify data is read by the browser directly from api.netlify.com.',
    },
    servers: [{ url: serverUrl }],
    paths: {
      '/api/cohort': post(
        'Add a year to the cohort and get percentiles',
        cohortSubmission,
        cohortResponse,
        'Stores eight integer counts under a salted hash of the account digest (Netlify Database). Percentiles appear only when at least 20 builders have opted in.',
      ),
      '/api/classify': post(
        'Label deploy titles',
        classifyRequest,
        classifyResponse,
        'Rules label what they can; the rest go to AI Gateway in one cached batch. source is paused when the spend ceiling is reached. Limit: 30 requests per minute per IP.',
      ),
      '/api/explain': post(
        'Describe a redesign in one sentence',
        explainRequest,
        explainResponse,
        'Both URLs must be Netlify deploy screenshots (https://d33wubrfki0l68.cloudfront.net). AI Gateway vision, cached by content hash in Netlify Database. Limit: 12 requests per minute per IP.',
      ),
      '/api/share': post('Publish a record', sharePayload, shareCreated, 'Aggregates only; unknown keys are rejected. The record opens at /r/{id} without signing in.'),
      '/api/share/{id}': {
        get: {
          summary: 'Read a published record',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', pattern: '^[A-Za-z0-9]{10}$' } }],
          responses: {
            '200': { description: 'The record, with how often it was opened and since when it has been kept', content: { 'application/json': { schema: schema(shareRecord) } } },
            '404': { description: 'No such record', content: { 'application/json': { schema: apiError } } },
          },
        },
      },
      '/api/health': {
        get: {
          summary: 'AI mode and spend against its ceiling',
          responses: { '200': { description: 'OK', content: { 'application/json': { schema: schema(healthResponse) } } } },
        },
      },
    },
  }
}
