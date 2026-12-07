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

/** The model boundary. Production calls AI Gateway; tests pass a stub here and nowhere else. */
export interface AiClient {
  classify(titles: string[]): Promise<{ labels: TitleLabel[]; usage: Usage }>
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

function usageOf(res: { usage?: { input_tokens?: number; output_tokens?: number } | null }): Usage {
  return { inputTokens: res.usage?.input_tokens ?? 0, outputTokens: res.usage?.output_tokens ?? 0 }
}

/** AI Gateway sets OPENAI_BASE_URL and OPENAI_API_KEY on Netlify after the first production deploy. */
export function gatewayClient(): AiClient | null {
  if (!process.env.OPENAI_BASE_URL) return null
  const openai = new OpenAI()
  return {
    async classify(titles) {
      const res = await openai.responses.parse({
        model: MODEL,
        instructions: CLASSIFY_INSTRUCTIONS,
        input: JSON.stringify(titles),
        text: { format: zodTextFormat(classifySchema, 'labels') },
        reasoning: { effort: 'none' },
      })
      const parsed = res.output_parsed
      if (!parsed || parsed.labels.length !== titles.length) throw new Error('classify_shape')
      return { labels: parsed.labels, usage: usageOf(res) }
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
