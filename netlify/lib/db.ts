import { getDatabase } from '@netlify/database'

/** The one thing server code needs from Postgres. pg.Pool and Neon's Pool both satisfy it. */
export interface Db {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<{ rows: T[] }>
}

let cached: Db | null = null

/** Production database from NETLIFY_DB_URL. Returns null when Netlify Database isn't provisioned. */
export function getDb(): Db | null {
  if (cached) return cached
  try {
    cached = getDatabase().pool as unknown as Db
    return cached
  } catch {
    return null
  }
}
