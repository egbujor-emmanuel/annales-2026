# ANNALES — agent guide

**Competition:** Netlify Unwrapped, Week 2 (year in review), primitives AI Gateway + Netlify Database.
**Deadline:** Mon 2026-12-14 23:59 PT = **2026-12-15 07:59 UTC**. Freeze at ~T-6h (2026-12-15 02:00 UTC). No production deploys after the deadline until Dec 18.
**Pitch:** Netlify kept every version of everything you shipped this year. ANNALES plays it back.
**Tagline:** Your 2026, from the record Netlify already keeps.

Read the relevant `PRD.md` section before implementing. Never re-derive from memory.

## Never lose sight of the rubric (equal weight; ties go to creativity, then primitive, then polish)

| Criterion (quoted) | How ANNALES hits it |
|---|---|
| **Creativity**: "original and delightful… fits the theme" | Time-lapse from Netlify's own deploy screenshots; auto-detected redesigns; live time travel into old deploys; judges see their own year |
| **Use of the Netlify primitive**: "meaningfully and effectively"; must "power a core feature" | **Database:** cohort percentiles across every builder, AI cache, share pages, spend ledger, migrations. **AI Gateway:** typed classification of commit titles, vision explanations of redesigns, narrative lines |
| **Polish**: "design, usability, reliability" | Film-like GSAP scenes; survives huge accounts (paced, progressive); a11y/Lighthouse 100; never blank (fallbacks everywhere) |

Pre-screen (pass/fail): theme fit, primitive powers a core feature, rules followed.

## Originality (as of 2026-12-07)

- Week 2 year-in-review entries all build "your year" from typed notes or a GitHub username: My 2026 Unwrapped, Work Wrapped, YearWrapped, Rebuts, ShipYear, Ship Log, ShipLog 2026, Yearglow, Yearbook.
- **None reads Netlify's own data.**
- The bar on depth and polish: **Standup Press** (two-model pipeline, one-click demo) and **ContextHeist** (39 tests, 4K video).
- Visual trap to avoid: Git City (6k★), which shows profiles as buildings. **Do not do a city.**

## Live-verified facts (2026-12-07)

- `https://api.netlify.com/api/v1/*`: CORS `*`, `authorization` header allowed; exposes `Link`, `Total`, `X-RateLimit-Limit/Remaining/Reset`, `Retry-After`.
- Deploy object includes `screenshot_url` (cloudfront webp 960×600, CORS `*`, public, `max-age=86400`). The preview toolbar appears in screenshots of private-project previews; crop or ignore the bottom 12% in the diff.
- Draft deploy permalinks on a new private project return **401**. Live frames must fall back to the screenshot.
- Team `emmanuel-chinedu-egbujor`: Free plan, **300 credits for the whole build and judging** (cycle started 2026-12-07; next reset ≈ 2027-01-07). Production deploy = 15 credits; preview deploys = 0; database = 10 credits per hour awake; AI ≈ 180 credits per $1.
- AI Gateway stays off until the first production deploy.
- Netlify Database needs `@netlify/database` in `package.json`. Migrations go in `netlify/database/migrations`.

## Invariants

1. The visitor's Netlify token never leaves the browser; `/api/*` never receives it.
2. Zero mock data. Unknown means an em dash. Our own build-week demo is labelled as ours.
3. The LLM labels and explains; deterministic code computes every number and ranking.
4. Integer counts only; percentiles only with n ≥ 20.
5. Never log secrets or tokens. Never commit `.env*`.
6. Every AI call goes through the cache, the rate limit and the spend ledger. `/api/explain` accepts only cloudfront screenshot URLs.
7. No AI attribution anywhere (no Co-Authored-By trailers, no "generated with" footers).

## Design tokens

See `DESIGN_SYSTEM.md`. Build to it strictly.
