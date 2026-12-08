import { getDatabase } from '@netlify/database'

/** The one thing server code needs from Postgres. pg.Pool and Neon's Pool both satisfy it. */
export interface Db {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<{ rows: T[] }>
}

export const QUERY_TIMEOUT_MS = 8_000

/** Fails a query after `ms` instead of letting a cold or unreachable database hold the function open. */
export function withTimeout(db: Db, ms = QUERY_TIMEOUT_MS): Db {
  return {
    query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<{ rows: T[] }> {
      let timer: ReturnType<typeof setTimeout> | undefined
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('db_timeout')), ms)
      })
      return Promise.race([db.query<T>(text, params), timeout]).finally(() => clearTimeout(timer))
    },
  }
}

let cached: Db | null = null

/** Production database from NETLIFY_DB_URL. Returns null when Netlify Database isn't provisioned. */
export function getDb(): Db | null {
  if (cached) return cached
  try {
    cached = withTimeout(getDatabase().pool as unknown as Db)
    return cached
  } catch {
    return null
  }
}
