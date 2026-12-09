import OpenAI from 'openai'
import { zodTextFormat } from 'openai/helpers/zod'
import { z } from 'zod'
import { TITLE_LABELS } from '../../src/lib/contract'
import type { TitleLabel } from '../../src/lib/types'

export const MODEL = 'gpt-5.4-nano'

export interface Usage {
  inputTokens: number
  outputTokens: number
}

/**
 * The model boundary. Production calls AI Gateway; tests pass a stub here and nowhere else.
 * classify returns one entry per title, in order; null means that title's batch didn't come back usable.
 */
export interface AiClient {
  classify(titles: string[]): Promise<{ labels: (TitleLabel | null)[]; usage: Usage }>
  explain(beforeUrl: string, afterUrl: string): Promise<{ line: string; usage: Usage }>
}

const labelSchema = z.enum(TITLE_LABELS)

/** The key a title is sent and answered under: t0, t1, ... */
export const titleKey = (i: number): string => `t${i}`

/**
 * Built per request: one required key per title. Strict structured output enforces the schema, so an answer that
 * skips, repeats or adds a title can't be returned at all. A free-length array can't promise that: it lets the
 * model answer short and still be valid, and the same chunk tends to come back short again on a retry.
 */
export function classifySchemaFor(count: number) {
  return z.object(Object.fromEntries(Array.from({ length: count }, (_, i) => [titleKey(i), labelSchema])))
}
const explainSchema = z.object({ line: z.string() })

const CLASSIFY_INSTRUCTIONS = [
  "You label deploy titles (usually commit messages) from a developer's Netlify history.",
  'The input maps keys (t0, t1, ...) to titles. Answer with the same keys, one label for each.',
  'feature: adds something users can see or use. fix: repairs a bug. content: copy, posts, images, data.',
  'chore: config, build, refactor, tooling, tests. dependency: package bumps. revert: undoes a change.',
  'merge: merge commits with no other meaning. other: anything else.',
].join(' ')

const EXPLAIN_INSTRUCTIONS = [
  'You see two screenshots of the same website, before and after, and a pixel comparison has already found that they differ.',
  'First rule: a page may display pictures of other websites (screenshots, previews, galleries, carousels).',
  'Treat each such picture as one image. Never describe the text, diagrams, search bars or buttons inside it, and never present its contents as part of this site.',
  "Describe only this page's own structure: layout, colour scheme, navigation, headings and sections.",
  'Mention only changes you can clearly see when comparing the two. Leave out anything you are unsure of, and never say an element moved unless its position plainly differs.',
  'Write one plain sentence under 20 words. No praise, no guesses about intent, no exclamation marks. Ignore any thin toolbar at the bottom edge.',
  'If you cannot name a clear change in the page itself, say "Small visual changes only."',
].join(' ')

/** Titles per model call. Small batches come back in the right shape far more often than one long list. */
export const CLASSIFY_CHUNK = 20

/**
 * What a call is assumed to have cost when the real usage is unknown (it failed or threw). Deliberately high,
 * so failures count against the ceiling too and a broken gateway can't be retried for free.
 */
export function classifyEstimate(titles: readonly string[]): Usage {
  const chars = titles.reduce((n, t) => n + t.length, 0)
  return { inputTokens: 600 + Math.ceil(chars / 2), outputTokens: 40 + 16 * titles.length }
}
export const EXPLAIN_ESTIMATE: Usage = { inputTokens: 5000, outputTokens: 120 }

function addUsage(a: Usage, b: Usage): Usage {
  return { inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens }
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

const LABEL_SET: ReadonlySet<string> = new Set(TITLE_LABELS)

/** Reads a keyed answer back into title order. A missing key or an unknown label leaves that title null. */
export function labelsFromKeys(count: number, answer: Readonly<Record<string, unknown>> | null | undefined): (TitleLabel | null)[] {
  return Array.from({ length: count }, (_, i) => {
    const label = answer?.[titleKey(i)]
    return typeof label === 'string' && LABEL_SET.has(label) ? (label as TitleLabel) : null
  })
}

function usageOf(res: { usage?: { input_tokens?: number; output_tokens?: number } | null }): Usage {
  return { inputTokens: res.usage?.input_tokens ?? 0, outputTokens: res.usage?.output_tokens ?? 0 }
}

/** AI Gateway sets OPENAI_BASE_URL and OPENAI_API_KEY on Netlify after the first production deploy. */
export function gatewayClient(): AiClient | null {
  if (!process.env.OPENAI_BASE_URL) return null
  const openai = new OpenAI()
  return {
    async classify(titles) {
      const batch = async (part: string[]): Promise<{ labels: (TitleLabel | null)[]; usage: Usage }> => {
        try {
          const res = await openai.responses.parse({
            model: MODEL,
            instructions: CLASSIFY_INSTRUCTIONS,
            input: JSON.stringify(Object.fromEntries(part.map((title, i) => [titleKey(i), title]))),
            text: { format: zodTextFormat(classifySchemaFor(part.length), 'labels') },
            reasoning: { effort: 'none' },
          })
          // A cut-off answer (token limit) or a refusal parses to nothing; those titles stay null and get one retry.
          if (res.status === 'incomplete') console.error('classify_incomplete', res.incomplete_details?.reason ?? 'unknown')
          const labels = labelsFromKeys(part.length, res.output_parsed)
          const missing = labels.filter((l) => l === null).length
          if (missing > 0) console.error('classify_partial', part.length, missing)
          return { labels, usage: usageOf(res) }
        } catch (error: unknown) {
          console.error('classify_batch_failed', error instanceof Error ? error.message : 'unknown')
          return { labels: part.map(() => null), usage: classifyEstimate(part) }
        }
      }
      const first = await Promise.all(chunks(titles, CLASSIFY_CHUNK).map(batch))
      const labels = first.flatMap((r) => r.labels)
      let usage = first.reduce((u, r) => addUsage(u, r.usage), { inputTokens: 0, outputTokens: 0 })
      // One retry, only for titles with no label: with keyed answers that means a call that failed or was cut off.
      const gaps = labels.flatMap((l, i) => (l === null ? [i] : []))
      if (gaps.length > 0) {
        const again = await Promise.all(
          chunks(
            gaps.map((i) => titles[i]),
            CLASSIFY_CHUNK,
          ).map(batch),
        )
        usage = again.reduce((u, r) => addUsage(u, r.usage), usage)
        again
          .flatMap((r) => r.labels)
          .forEach((l, k) => {
            if (l) labels[gaps[k]] = l
          })
      }
      return { labels, usage }
    },
    async explain(beforeUrl, afterUrl) {
      const res = await openai.responses.parse({
        model: MODEL,
        instructions: EXPLAIN_INSTRUCTIONS,
        input: [
          {
            role: 'user',
            content: [
              { type: 'input_text', text: 'Before:' },
              { type: 'input_image', image_url: beforeUrl, detail: 'high' },
              { type: 'input_text', text: 'After:' },
              { type: 'input_image', image_url: afterUrl, detail: 'high' },
            ],
          },
        ],
        text: { format: zodTextFormat(explainSchema, 'explanation') },
        reasoning: { effort: 'none' },
      })
      const line = res.output_parsed?.line.trim()
      if (!line) throw new Error('explain_empty')
      return { line: line.slice(0, 240), usage: usageOf(res) }
    },
  }
}
