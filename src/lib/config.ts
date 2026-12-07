/**
 * Netlify OAuth client ids are public by design: they appear in every sign-in URL.
 * Each app is registered for exactly one redirect URI (verified 2026-12-07), and Netlify refuses all others.
 */
const CLIENTS: Record<string, string> = {
  'https://tabula-k7r2.netlify.app': '1_0wITMmOD4sRrdnVJuta9e-WvkLdZiFYl-y_bRg57A',
  'http://localhost:8888': '5woAF8X_alIRNh77aJA6T9hpIrTfOXB0m3AE861plwM',
}

export const AUTHORIZE_URL = 'https://app.netlify.com/authorize'
export const REDIRECT_PATH = '/year'

export function clientIdFor(origin: string): string | null {
  return CLIENTS[origin] ?? null
}
