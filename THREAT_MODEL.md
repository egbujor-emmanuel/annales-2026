# Threat model

Annales handles one secret: the visitor's Netlify OAuth token. It has full access to their account, because Netlify OAuth has no scopes. Everything below protects that token, the visitor's privacy, and our 300 Netlify credits.

## Invariants and the tests that hold them

| # | Invariant | How it's enforced | Test |
|---|---|---|---|
| 1 | The token never leaves the browser except to `api.netlify.com` | Implicit grant (the token arrives in the URL fragment, which isn't sent to servers). `netlifyGet` refuses any other origin. `callApi` sends no credentials and no `Authorization` header | `src/lib/netlifyApi.test.ts` (refuses other hosts), `src/lib/apiClient.test.ts` (no auth header), `tests/e2e/annales.spec.ts` "never sends the token to /api" |
| 2 | Our functions refuse a token even if one is sent | `parseJson` and `refuseTokens` reject an `Authorization` header and token-shaped bodies (`nfp_…`, `"token":`, `"access_token":`) before parsing | `netlify/lib/http.test.ts` |
| 3 | A forged OAuth return is ignored | A random 128-bit `state` is stored before redirect, checked on return, and consumed either way. The token's shape is validated. The fragment is stripped from the URL at once | `src/lib/auth.test.ts`, e2e "ignores a sign-in it did not start" |
| 4 | Only our registered addresses can receive tokens | Each Netlify OAuth app has one redirect URI. Netlify returns 400 for others (verified 2026-12-07 by requesting authorize with a hostile redirect_uri) | Manual check, not automated: a test would need a live OAuth app |
| 5 | No server-side request forgery through the vision model | `/api/explain` accepts only `https://d33wubrfki0l68.cloudfront.net/<24-hex deploy id>/<file>`, by URL parse, not by prefix: no port, credentials, query or fragment, so one image has exactly one cache key | `netlify/lib/http.test.ts` "only forwards Netlify screenshot URLs" (covers http, look-alike hosts, metadata IPs) |
| 6 | Credits can't be drained | AI answers are cached by content hash. Titles are cached one by one, so reordering or padding a batch can't force a paid call. Every model call is written to the spend ledger, failed ones included at a deliberately high estimate, and the ledger blocks new AI calls at a ceiling (`AI_CEILING_MICRO_USD`, default $0.30 ≈ 54 credits), and no single hour may use more than three tenths of it. Per-IP rate limits apply (classify 60/min, explain 12/min, cohort 10/min, share 20/min, health 30/min). Request bodies are capped at 16 KB. Records are capped at 20,000 rows | `netlify/lib/services.test.ts` (cache, per-title cache, hourly cap, ceiling, paused after ceiling, failed calls recorded at a high estimate) |
| 7 | The cohort can't identify anyone | The browser sends SHA-256 of the account ids; the server salts and hashes again (`COHORT_SALT`). Only 8 integer counts are stored. Percentiles are shown only at n ≥ 20; below that only counts of others above and below | `netlify/lib/services.test.ts` "stores a salted hash", "refuses a percentile until 20" |
| 8 | Record pages can't carry anything but aggregates, or AI text Annales didn't write | A strict zod schema: unknown keys are rejected, site names must match `^[a-z0-9-]+$`, image URLs must be Netlify screenshots. The server replaces every redesign sentence with the cached explanation for that exact pair, or none | `netlify/lib/http.test.ts` "share records accept aggregates only", `netlify/lib/services.test.ts` "keeps only AI sentences Annales wrote" |
| 9 | Nothing invented | Unknown values render as a dash or a stated reason. Cancelled builds aren't failures. In-flight deploys aren't counted | `src/lib/year.test.ts`, `src/lib/failures.test.ts`, `src/lib/loader.test.ts` |
| 10 | The model never decides a number | Counts, streaks, percentiles and redesign ranking are deterministic code. The model only labels titles and writes one sentence, and the UI marks every AI sentence | `src/lib/visualDiff.real.test.ts` (ranking on real screenshots), `netlify/lib/services.test.ts` (rules first, model only for unknowns) |

## Browser hardening

- CSP: `default-src 'self'`; scripts only from self; images only from self and the screenshot CDN; `connect-src` limited to self, `api.netlify.com` and the CDN; `frame-src 'none'`; `frame-ancestors 'none'`; `form-action` self and `app.netlify.com`.
- `Referrer-Policy: no-referrer`, so the `/year` URL never leaks in a Referer header, even in the instant before the fragment is stripped.
- HSTS and `X-Content-Type-Options: nosniff`.
- The token is kept in `sessionStorage`, so it's gone when the tab closes. Sign-out clears it.
- No `dangerouslySetInnerHTML` anywhere. Deploy titles, commit messages and error messages are rendered as text.

## What we accept

- An XSS on our origin could read the token from session storage. The strict CSP and text-only rendering are the mitigations, and there are no third-party scripts.
- Netlify OAuth tokens can't be narrowed in scope. Annales only ever issues GET requests to the API.
