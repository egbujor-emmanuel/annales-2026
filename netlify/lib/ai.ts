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

const classifySchema = z.object({ labels: z.array(z.enum(TITLE_LABELS)) })
const explainSchema = z.object({ line: z.string() })

const CLASSIFY_INSTRUCTIONS = [
  'You label deploy titles (usually commit messages) from a developer\'s Netlify history.',
  'Return exactly one label per title, in the same order.',
  'feature: adds something users can see or use. fix: repairs a bug. content: copy, posts, images, data.',
  'chore: config, build, refactor, tooling, tests. dependency: package bumps. revert: undoes a change.',
  'merge: merge commits with no other meaning. other: anything else.',
].join(' ')

const EXPLAIN_INSTRUCTIONS = [
  'You see two screenshots of the same website: before, then after a deploy.',
  'Write one plain sentence, under 20 words, saying what visibly changed in the design or content.',
  'Name concrete things (the hero, the colour scheme, the navigation, a new section).',
  'Ignore any thin toolbar at the bottom edge. No praise, no guesses about intent, no exclamation marks.',
  'If nothing meaningful changed, say "Small visual changes only."',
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
export const EXPLAIN_ESTIMATE: Usage = { inputTokens: 3000, outputTokens: 120 }

function addUsage(a: Usage, b: Usage): Usage {
  return { inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens }
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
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
            input: JSON.stringify(part),
            text: { format: zodTextFormat(classifySchema, 'labels') },
            reasoning: { effort: 'none' },
          })
          const parsed = res.output_parsed
          // A list of the wrong length can't be lined up with the titles, so none of it is trusted.
          if (!parsed || parsed.labels.length !== part.length) {
            console.error('classify_shape', part.length, parsed?.labels.length ?? 0)
            return { labels: part.map(() => null), usage: usageOf(res) }
          }
          return { labels: parsed.labels, usage: usageOf(res) }
        } catch (error: unknown) {
          console.error('classify_batch_failed', error instanceof Error ? error.message : 'unknown')
          return { labels: part.map(() => null), usage: classifyEstimate(part) }
        }
      }
      const results = await Promise.all(chunks(titles, CLASSIFY_CHUNK).map(batch))
      return {
        labels: results.flatMap((r) => r.labels),
        usage: results.reduce((u, r) => addUsage(u, r.usage), { inputTokens: 0, outputTokens: 0 }),
      }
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
              { type: 'input_image', image_url: beforeUrl, detail: 'low' },
              { type: 'input_text', text: 'After:' },
              { type: 'input_image', image_url: afterUrl, detail: 'low' },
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
