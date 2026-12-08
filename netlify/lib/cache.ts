import { createHash } from 'node:crypto'
import type { Db } from './db'

export function cacheKey(kind: string, model: string, input: unknown): string {
  return createHash('sha256').update(`${kind}\n${model}\n${JSON.stringify(input)}`).digest('hex')
}

export async function readCache<T>(db: Db, key: string): Promise<T | null> {
  const { rows } = await db.query<{ value: T }>('SELECT value FROM ai_cache WHERE key = $1', [key])
  return rows[0]?.value ?? null
}

export async function writeCache(db: Db, key: string, kind: string, value: unknown): Promise<void> {
  await db.query('INSERT INTO ai_cache (key, kind, value) VALUES ($1, $2, $3) ON CONFLICT (key) DO NOTHING', [key, kind, JSON.stringify(value)])
}

export async function readCacheMany<T>(db: Db, keys: readonly string[]): Promise<Map<string, T>> {
  if (keys.length === 0) return new Map()
  const { rows } = await db.query<{ key: string; value: T }>('SELECT key, value FROM ai_cache WHERE key = ANY($1::text[])', [keys])
  return new Map(rows.map((r) => [r.key, r.value]))
}
