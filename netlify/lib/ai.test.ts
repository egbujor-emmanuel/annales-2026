import { describe, expect, it } from 'vitest'
import { classifySchemaFor, labelsFromKeys, titleKey } from './ai'
import { zodTextFormat } from 'openai/helpers/zod'

describe('classifySchemaFor', () => {
  it('requires exactly one key per title, so a short answer is not a valid answer', () => {
    const schema = classifySchemaFor(3)
    expect(schema.safeParse({ t0: 'fix', t1: 'chore', t2: 'feature' }).success).toBe(true)
    expect(schema.safeParse({ t0: 'fix', t1: 'chore' }).success).toBe(false)
    expect(schema.safeParse({ t0: 'fix', t1: 'chore', t2: 'not-a-label' }).success).toBe(false)
  })

  it('compiles to a strict JSON schema with every key required and no extras allowed', () => {
    const format = zodTextFormat(classifySchemaFor(20), 'labels') as unknown as {
      strict: boolean
      schema: { required: string[]; additionalProperties: boolean }
    }
    expect(format.strict).toBe(true)
    expect(format.schema.required).toEqual(Array.from({ length: 20 }, (_, i) => titleKey(i)))
    expect(format.schema.additionalProperties).toBe(false)
  })
})

describe('labelsFromKeys', () => {
  it('reads answers back in title order, whatever order the keys come in', () => {
    expect(labelsFromKeys(3, { t2: 'fix', t0: 'feature', t1: 'chore' })).toEqual(['feature', 'chore', 'fix'])
  })

  it('leaves a title null when its key is missing or its label is unknown', () => {
    expect(labelsFromKeys(3, { t0: 'fix', t2: 'nonsense' })).toEqual(['fix', null, null])
  })

  it('returns all nulls when nothing parsed', () => {
    expect(labelsFromKeys(2, null)).toEqual([null, null])
  })
})
