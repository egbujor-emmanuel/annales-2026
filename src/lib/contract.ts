import { z } from 'zod'

/** The only screenshot host we read or forward (Netlify's deploy screenshot CDN, verified 2026-12-07). */
export const SCREENSHOT_HOST = 'd33wubrfki0l68.cloudfront.net'

/** Deploy screenshots live under the deploy's 24-hex id. No query or fragment, so one image has one cache key. */
const SCREENSHOT_PATH = /^\/[0-9a-f]{24}\/[A-Za-z0-9_.-]{1,160}\.(webp|png|jpe?g)$/

export const screenshotUrl = z
  .string()
  .max(512)
  .refine((u) => {
    try {
      const url = new URL(u)
      return (
        url.protocol === 'https:' &&
        url.hostname === SCREENSHOT_HOST &&
        url.port === '' &&
        url.username === '' &&
        url.search === '' &&
        url.hash === '' &&
        SCREENSHOT_PATH.test(url.pathname)
      )
    } catch {
      return false
    }
  }, 'not_a_netlify_screenshot')

const count = z.number().int().min(0).max(1_000_000)

export const COHORT_METRICS = ['total', 'production', 'failed', 'activeDays', 'longestDayStreak', 'nightDeploys', 'sites', 'redesigns'] as const
export type CohortMetric = (typeof COHORT_METRICS)[number]

export const cohortSubmission = z
  .object({
    /** SHA-256 hex of the Netlify account id, computed in the browser. The server salts it again. */
    accountDigest: z.string().regex(/^[0-9a-f]{64}$/),
    year: z.number().int().min(2015).max(2100),
    total: count,
    production: count,
    failed: count,
    activeDays: z.number().int().min(0).max(366),
    longestDayStreak: z.number().int().min(0).max(366),
    nightDeploys: count,
    sites: count,
    redesigns: count,
  })
  .strict()
export type CohortSubmission = z.infer<typeof cohortSubmission>

export const percentile = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('percentile'), value: z.number().int(), n: z.number().int() }),
  z.object({ kind: z.literal('too_few'), n: z.number().int(), needed: z.number().int(), below: z.number().int(), above: z.number().int() }),
])

export const cohortResponse = z.object({
  n: z.number().int(),
  percentiles: z.record(z.enum(COHORT_METRICS), percentile),
})
export type CohortResponse = z.infer<typeof cohortResponse>

export const TITLE_LABELS = ['feature', 'fix', 'content', 'chore', 'dependency', 'revert', 'merge', 'other'] as const

export const classifyRequest = z.object({ titles: z.array(z.string().min(1).max(200)).min(1).max(60) }).strict()
export type ClassifyRequest = z.infer<typeof classifyRequest>
export const classifyResponse = z.object({
  /** One per title, in order. null: the rules couldn't place it and the model didn't answer this time. */
  labels: z.array(z.enum(TITLE_LABELS).nullable()),
  source: z.enum(['ai', 'cache', 'paused']),
})
export type ClassifyResponse = z.infer<typeof classifyResponse>

export const explainRequest = z.object({ before: screenshotUrl, after: screenshotUrl }).strict()
export type ExplainRequest = z.infer<typeof explainRequest>
export const explainResponse = z.object({ line: z.string().nullable(), source: z.enum(['ai', 'cache', 'paused']) })
export type ExplainResponse = z.infer<typeof explainResponse>

/** What a visitor may publish at /r/<id>. Aggregates only; strict, so nothing else rides along. */
export const sharePayload = z
  .object({
    year: z.number().int().min(2015).max(2100),
    siteName: z.string().min(1).max(63).regex(/^[a-z0-9-]+$/),
    total: count,
    production: count,
    failed: count,
    activeDays: z.number().int().min(0).max(366),
    busiestMonth: z.number().int().min(1).max(12).nullable(),
    longestFailStreak: z.number().int().min(0).max(10_000),
    frames: z.array(screenshotUrl).max(24),
    redesigns: z
      .array(z.object({ before: screenshotUrl, after: screenshotUrl, dateIso: z.string().datetime(), line: z.string().max(240).nullable() }).strict())
      .max(3),
  })
  .strict()
export type SharePayload = z.infer<typeof sharePayload>

/** A record as read back: what was published, plus how often it was opened and since when it's been kept. */
export const shareRecord = sharePayload.extend({ views: z.number().int().min(0), keptSince: z.string().datetime() })
export type ShareRecord = z.infer<typeof shareRecord>

export const shareCreated = z.object({ id: z.string().regex(/^[A-Za-z0-9]{10}$/) })

export const healthResponse = z.object({
  ok: z.boolean(),
  mode: z.enum(['full', 'ai-paused', 'no-database']),
  aiSpentMicroUsd: z.number().int().nullable(),
  aiCeilingMicroUsd: z.number().int(),
  cohortN: z.number().int().nullable(),
})
export type HealthResponse = z.infer<typeof healthResponse>

export type ApiErrorCode = 'bad_request' | 'token_refused' | 'not_found' | 'ai_paused' | 'unavailable' | 'method_not_allowed'
