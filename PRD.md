# ANNALES — PRD (source of truth)

Read the relevant section before implementing. Never re-derive from memory.

## 0. The task, deepened (global rule §1, written 2026-12-07)

**Asked:** a Netlify Unwrapped Week 2 entry, "year in review" theme, on AI Gateway + Netlify Database.

**What a top team would add without being asked:**
- **Senior product designer and motion director:** make it play like a short film with one opening shot (the time-lapse), not a deck of stat cards. Every frame shows the visitor's real data.
- **Staff frontend engineer:**
  - make it survive the judges' huge accounts: paced requests under the API rate limit, progressive rendering, most active sites first, a cache for second visits;
  - keep the token in the browser (no server ever sees it);
  - run pixel work in a Web Worker.
- **Computer-vision engineer:** find redesigns with a perceptual diff between consecutive deploy screenshots, robust to noise (Netlify's preview toolbar, carousels, timestamps). A vision model only explains the top moments.
- **Data engineer:** an anonymous cohort table with honest percentiles (n shown, never invented), using integer counts only.
- **Platform engineer:** spend credits like money. Durable CDN cache, an AI cache keyed by content hash, rate limits, and a credit circuit breaker that turns AI features off before the team pauses.

**Rawest material:**
- Netlify REST API (`swagger.yml`, saved in `research/raw/`): `GET /api/v1/sites`, `GET /api/v1/sites/{id}/deploys` (`screenshot_url`, `title`, `commit_ref`, `error_message`, `context`, `state`, `branch`, `framework`, `created_at`, `published_at`, `review_url`), `GET /api/v1/accounts`, team members.
- Real deploy screenshots from `d33wubrfki0l68.cloudfront.net`.
- Deploy permalinks.
- AI Gateway's live model list (`/api/v1/ai-gateway/providers/detailed`).
- `@netlify/database` docs.

**Methods and tools:**
- OAuth2 implicit grant (token in the URL fragment, held in memory and sessionStorage).
- `Link`-header pagination and `X-RateLimit-*` pacing.
- Downscaled grayscale frames compared by tone-histogram distance plus a block-SSIM-style score in a Worker.
- Typed classification through AI Gateway (structured output).
- Postgres via `@netlify/database` with migrations.
- GSAP + ScrollTrigger + Lenis; React Bits where it fits.

**External checks (not us):**
- Vitest unit and integration (≥80% on `src/lib`).
- Playwright end to end at 390, 768 and 1440 px.
- Lighthouse a11y, best practices and SEO at 100.
- axe with 0 violations.
- chrome-devtools performance trace.
- A cold-visitor run against the live deploy.
- santa-method (2 reviewers) + gan-evaluator against the quoted rubric.
- `judging.md` §8 checklist on submission day.

## 1. Problem and promise

Every Netlify deploy is an immutable, dated version of a site with its own link and a screenshot, kept for the site's retention period. Nobody ever showed builders that history. **ANNALES replays your 2026 on Netlify from the record Netlify already keeps.**

**One line:** "Every Netlify deploy is a dated, photographed version of your site. Annales plays your year back from them."

**Story for judges:** Matt signs in with his Netlify account. Within seconds his own sites start to change on screen, deploy by deploy, through 2026. ANNALES stops on the day his main site was redesigned and says what changed. It shows the build that failed eleven times before it shipped, and where his year sits among every builder who opened ANNALES.

## 2. Flow

1. `/`, the first screen: a real time-lapse playing (2026 production deploys of 12 public open-source sites on Netlify, each named) and one button: **Sign in with Netlify**. Secondary link: "Judges, start here" → `/judges`.
2. **OAuth (implicit grant):** redirect to `app.netlify.com/authorize?response_type=token&client_id=…&redirect_uri=…/year`. The token returns in the fragment; we strip it from the URL immediately.
3. **`/year`, loading as a scene, not a spinner:**
   - list accounts, then sites (all teams);
   - rank sites by 2026 activity (`updated_at` first, then deploy count);
   - fetch deploys newest-first, paced;
   - the film starts once the first site has ≥ 8 deploys with screenshots, and later sites stream in.
4. **The film** (scroll-driven chapters):
   1. *The reel*: the busiest photographed site, version by version (up to 40 frames sampled across the year), in a 3D lens reel.
   2. *The redesigns*: the top 3 moments by visual change, each with before/after and one sentence that code writes from the vision model's fixed choices (colour scheme and layout of both versions, and what changed most). "Open the site as it was": that deploy's own Netlify address, in a new tab.
   3. *What you shipped*: commit titles classified as feature / fix / content / chore / dependency / revert; the busiest month; the 2 a.m. deploys.
   4. *The hard ones*: failed deploys grouped by cause from `error_message`; the longest failure streak before a success.
   5. *Your team*: if the account is a team, who shipped which sites (from deploy `committer`/user where available).
   6. *Among everyone*: percentiles against the cohort table, with n shown.
   7. *Your record*: a shareable page `/r/<id>` with aggregates only, opt-in.
5. **Sign out:** clear the token. Nothing about the account is kept server-side unless the visitor opts in to the cohort or a share page.

## 3. Architecture

```
Browser (React + GSAP/Lenis)
 ├─ Netlify API (CORS *, Bearer token held in the browser only)  ← all account data
 ├─ cloudfront screenshots (CORS *) → Worker: perceptual diff     ← redesign detection, 0 credits
 └─ /api/* Netlify Functions (no token ever sent)
      ├─ POST /api/cohort    anonymous aggregates → Netlify Database → percentiles
      ├─ POST /api/classify  commit titles (hashed cache) → AI Gateway typed output
      ├─ POST /api/explain   two screenshot URLs (cloudfront only) → AI Gateway vision → one line
      ├─ POST /api/share     opt-in record → Netlify Database → /r/<id>
      └─ GET  /api/health    credits meter, mode (full | ai-paused)
Netlify Database (Postgres): cohort_entries, ai_cache, shares, spend_ledger
```

Verified live 2026-12-07:
- `api.netlify.com` preflight returns `Access-Control-Allow-Origin: *`, allows the `authorization` header, and exposes `Link`, `Total` and `X-RateLimit-*`.
- Screenshot CDN returns `Access-Control-Allow-Origin: *`, `max-age=86400`.
- A CLI draft deploy got a `screenshot_url` (960×600 webp) within seconds.
- Draft permalinks on a new private project return 401, so live time travel must fall back to screenshots.

## 4. Policy and invariants

1. **The token never leaves the browser.** No function accepts it. A test asserts that no `/api` request carries `Authorization` or a token.
2. **Zero mock data.** Every number comes from the visitor's account, the cohort table (with n), our own build week (labelled), or the public sites' production deploys read from the Netlify API (named). If unknown, show an em dash.
3. **The LLM proposes, code decides.** Percentiles, counts, streaks and redesign ranking are deterministic. The model only labels titles and picks colour scheme, layout and what changed most from fixed choices; code writes the sentence, and the UI marks it Read by AI.
4. **Credits are money.**
   - AI calls are cached by content hash in `ai_cache`.
   - `/api/explain` accepts only `d33wubrfki0l68.cloudfront.net` URLs (no SSRF).
   - Per-IP rate limits apply.
   - `spend_ledger` sums estimated credits; at the configured ceiling, AI endpoints return `ai_paused` and the UI degrades to deterministic copy.
5. **Cohort honesty.** Percentiles are shown only when n ≥ 20; otherwise show the raw comparison "n builders so far". Each browser session submits at most one entry per account id hash (SHA-256 of account id + server salt).
6. **API politeness.** Read `X-RateLimit-Remaining`/`Reset`, keep ≥ 10% headroom, back off on 429 using `Retry-After`.

## 5. Tests

- **Unit** (`src/lib`): pagination parsing, rate pacer, year aggregation (busiest month, night deploys, failure streaks, deploy contexts), title pre-classification heuristics, perceptual diff and redesign ranking, percentile maths.
- **Integration:** functions against `@netlify/database-dev`; AI calls stubbed only at the network boundary in tests (never in the product).
- **End to end (Playwright):** cold visit, judge path, the signed-in flow with a real token from env (CI-skipped without one), 3 viewports.
- **Invariant tests:** the THREAT_MODEL.md table.

## 6. Scope discipline

- One theme (year in review), one product, full depth.
- Not building: editing anything in the account, writing to Netlify, storing tokens, or tracking visitors.
- Order: spikes → data engine → film → AI/cohort → polish → submission package.
