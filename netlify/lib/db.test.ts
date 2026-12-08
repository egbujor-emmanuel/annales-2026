import { describe, expect, it } from 'vitest'
import { withTimeout, type Db } from './db'

describe('withTimeout', () => {
  it('passes results through', async () => {
    const db: Db = { query: async <T,>() => ({ rows: [{ a: 1 }] as T[] }) }
    expect(await withTimeout(db, 50).query('SELECT 1')).toEqual({ rows: [{ a: 1 }] })
  })

  it('fails fast when the database never answers', async () => {
    const db: Db = { query: () => new Promise(() => {}) }
    await expect(withTimeout(db, 20).query('SELECT 1')).rejects.toThrow('db_timeout')
  })
})
