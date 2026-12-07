import type { Config } from '@netlify/functions'
import { cohortSubmission } from '../../src/lib/contract'
import { getDb } from '../lib/db'
import { fail, json, parseJson } from '../lib/http'
import { submitCohort } from '../lib/services'

export default async (req: Request): Promise<Response> => {
  const parsed = await parseJson(req, cohortSubmission)
  if (!parsed.ok) return parsed.response
  const db = getDb()
  const salt = process.env.COHORT_SALT
  if (!db || !salt) return fail('unavailable', 503, 'The cohort table is not available.')
  try {
    return json(await submitCohort(db, parsed.value, salt))
  } catch (error: unknown) {
    console.error('cohort_failed', error instanceof Error ? error.message : 'unknown')
    return fail('unavailable', 503, 'The cohort table did not answer.')
  }
}

export const config: Config = { path: '/api/cohort' }
