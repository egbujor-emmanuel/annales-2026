import { describe, expect, it } from 'vitest'
import { zodTextFormat } from 'openai/helpers/zod'
import { CHANGES, explainLine, explainSchema } from './explain-line'

const light2 = { scheme: 'light', layout: 'two-column page' } as const

describe('explainLine', () => {
  it('names both looks when colour and layout both changed', () => {
    const line = explainLine({ before: light2, after: { scheme: 'dark', layout: 'grid of cards' }, mostChanged: 'details only' })
    expect(line).toBe('It went from a light two-column page to a dark grid of cards.')
  })

  it('names only the colour change when the layout stayed', () => {
    expect(explainLine({ before: light2, after: { ...light2, scheme: 'dark' }, mostChanged: 'accent colours' })).toBe(
      'The two-column page stayed, but it went from light to dark.',
    )
  })

  it('names only the layout change when the colours stayed', () => {
    expect(explainLine({ before: light2, after: { ...light2, layout: 'grid of cards' }, mostChanged: 'details only' })).toBe(
      'It stayed light but went from a two-column page to a grid of cards.',
    )
  })

  it('never says nothing changed: every choice yields a sentence about a change', () => {
    for (const mostChanged of CHANGES) {
      const line = explainLine({ before: light2, after: light2, mostChanged })
      expect(line.startsWith('The same light two-column page, ')).toBe(true)
      expect(line).not.toMatch(/small|nothing|no change/i)
    }
  })
})

describe('explainSchema', () => {
  it('rejects answers outside the fixed choices, so no widget or free text can be named', () => {
    expect(explainSchema.safeParse({ before: light2, after: light2, mostChanged: 'search bar' }).success).toBe(false)
    expect(explainSchema.safeParse({ before: { scheme: 'light', layout: 'carousel with search' }, after: light2, mostChanged: 'main image' }).success).toBe(
      false,
    )
  })

  it('compiles to a strict JSON schema', () => {
    const format = zodTextFormat(explainSchema, 'explanation') as unknown as { strict: boolean; schema: { required: string[] } }
    expect(format.strict).toBe(true)
    expect(format.schema.required).toEqual(['before', 'after', 'mostChanged'])
  })
})
