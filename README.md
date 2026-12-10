# Annales

**Every Netlify deploy is a dated, photographed version of your site. Annales plays your year back from them.**

[Live app](https://annales-app.netlify.app), [Walkthrough video (2 min)](https://github.com/egbujor-emmanuel/annales-2026/releases/tag/submission-v1), [Deck](deck/annales-deck.pdf), [Judges, start here](https://annales-app.netlify.app/judges), [How it works](https://annales-app.netlify.app/how), [Write-up](docs/WRITEUP.md), [Threat model](THREAT_MODEL.md), [License: MIT](LICENSE)

You shipped all year. Every time you did, Netlify kept that version of your site at its own address and took a screenshot of it. Almost nobody ever looks at them. Every other year-in-review asks you to type your year in or reads a GitHub username; Annales reads the record Netlify already keeps and plays it back as a short film: your sites, the redesigns it finds by pixel, every day you shipped and the builds that broke.

![The redesign Annales found, with its Read by AI sentence, and a public record page kept in Netlify Database](deck/img/primitives.png)

## How to test (2 minutes, no setup)

Your own Netlify account is the test account. There's nothing to install and no keys to paste.

| Step | What to do | What you should see |
|---|---|---|
| 1 | Open [annales-app.netlify.app](https://annales-app.netlify.app) | The reel already playing: real 2026 production deploys of 12 public open-source sites on Netlify (kubernetes.io, vite.dev, vuejs.org…), each opened at its own deploy address. Sign in and it becomes your own deploys |
| 2 | Press **Sign in with Netlify** and approve | You're back on `/year`, and your sites load one by one |
| 3 | Scroll | You fly through a tunnel of your own deploy screenshots, then see the first version of the year and your busiest photographed site's reel, version by version |
| 4 | Keep scrolling | Every day of your year as a calendar (longest run, busiest day with its real commit titles), the redesigns with a one-line AI description each, what you shipped, the builds that failed, your team, and your first and latest versions side by side |
| 5 | Press **Add my counts and compare**, then **Publish my record** | Your place among other builders (with n), and a public `/r/<id>` page to open in a private window |

No deploys in 2026? The start page plays real 2026 deploys of 12 public open-source sites, and any published record page opens without signing in.

Run it locally:

```bash
npm install
npm test                 # unit and integration tests (the database tests start a real local Postgres)
npm run build
netlify serve --port 8888   # production build with functions; sign-in works on localhost:8888
npm run e2e              # Playwright at 390, 768 and 1440 px, with axe
```

## What it does

Every Netlify deploy is immutable. It keeps its own address, its build record and a screenshot of how the site looked. Annales reads that record for this year and turns it into a short film, told in acts. Netlify deletes deploys after each site’s retention period (this team’s Free sites report 90 days), so the film covers as much of the year as Netlify still keeps and says where that starts:

1. **The opening.** Scroll flies you through a tunnel of your year's own deploy screenshots.
2. **It started on…** The first version Netlify photographed this year, with its commit title.
3. **The reel.** Your busiest site that Netlify photographed (it says so when that isn’t your busiest overall), version by version, in a 3D lens reel; each frame opens at its own deploy address.
4. **The year in days.** Every day as a calendar: how many deploys, which days a build failed, your longest run, your busiest day quoted from its real commit titles. A year that fits in a month or two is drawn close-up, with each day's deploy count.
5. **The redesigns.** A Web Worker compares each version of that site with the one before it (up to 160 screenshots, sampled evenly) in your browser and stops on the biggest visual changes. A vision model reads the colour scheme and layout of both versions, and what changed most, from fixed choices, and code writes the sentence. Every version Netlify still keeps opens at its own address.
6. **What you shipped.** Deploy titles sorted into features, fixes, content and the rest (rules first, then AI for the leftovers); the busiest month; deploys between midnight and 5 a.m.; build hours; deploys made by Netlify Agent Runners.
7. **The hard ones.** Failed builds grouped by cause, the longest losing streak, and the deploy that got it building again. Cancelled builds aren't counted as failures.
8. **Your team.** Who shipped what, from your team's member list and Git committers. Names never leave the browser.
9. **Among everyone.** Your production deploys set against the public sites on the start page whose kept record covers the same days, then an opt-in comparison with every builder who has used Annales. From 20 builders it’s a percentile; below that, a plain standing ("more than 2 of the 3 other builders so far"), with n always shown.
10. **The ending.** Your first and latest versions side by side.
11. **Your record.** An opt-in public page with the time-lapse, the redesigns and your totals.

## Why Netlify Database and AI Gateway are essential

- **Netlify Database** holds the cohort that makes "among everyone" possible, the AI answer cache that keeps each screenshot pair from being paid for twice, the record pages, and the spend ledger that switches AI off before it can drain the project. Four tables, versioned migrations in [`netlify/database/migrations`](netlify/database/migrations). Without it there's no comparison, no sharing and no safe AI.
- **AI Gateway** reads the colour scheme and layout of both versions, and what changed most, for each redesign and for your site's first and latest version (the film's ending), from fixed choices that code turns into one sentence, and typed labels for deploy titles the rules can't sort (`gpt-5.4-nano`, structured output). The model never computes a number: counts, streaks, percentiles and the redesign ranking are deterministic code.

## Architecture

```
Browser (React 19, GSAP + ScrollTrigger, Lenis)
 ├─ api.netlify.com           ← OAuth token held in this tab only; paced reads of teams, sites, deploys
 ├─ screenshot CDN → Worker   ← perceptual diff, 48×30 grayscale, 0 credits
 └─ /api/* Netlify Functions  ← never receive the token (they refuse one)
      ├─ POST /api/cohort     8 counts → Netlify Database → standing, percentiles from n ≥ 20
      ├─ POST /api/classify   unknown titles → cache → AI Gateway (typed)
      ├─ POST /api/explain    two screenshot URLs (CDN only) → cache → AI Gateway (vision)
      ├─ POST/GET /api/share  strict aggregates → Netlify Database → /r/<id>
      └─ GET  /api/health     AI mode and spend against its ceiling
```

## Proof

| Claim | Where to check |
|---|---|
| Redesign detection works on real Netlify screenshots | [`src/lib/visualDiff.real.test.ts`](src/lib/visualDiff.real.test.ts), using screenshots of three real deploys |
| The token never reaches our functions | [`netlify/lib/http.test.ts`](netlify/lib/http.test.ts), [`src/lib/apiClient.test.ts`](src/lib/apiClient.test.ts), e2e "never sends the token to /api" |
| Cohort, cache and spend ceiling work against real Postgres | [`netlify/lib/services.test.ts`](netlify/lib/services.test.ts) (runs on `@netlify/database-dev`) |
| Every invariant has a test | [THREAT_MODEL.md](THREAT_MODEL.md) |
| AI Gateway and Netlify Database work in production | [`/api/health`](https://annales-app.netlify.app/api/health) reports `mode: full` and the AI spend recorded in the ledger. A record published from Annales's own build week (a small one: 4 deploys), with its view count read from the database: [`/r/UdiTWXujBJ`](https://annales-app.netlify.app/r/UdiTWXujBJ) |
| Claims are checked, not just written | [`evidence/claims.json`](evidence/claims.json) maps each public claim to files, tests and a live request; `npm run evidence:verify` runs them |

## Video, deck and write-up

- **Walkthrough video:** [release `submission-v1`](https://github.com/egbujor-emmanuel/annales-2026/releases/tag/submission-v1). Real footage of the live app at 1x, captured frame by frame so every scroll is smooth, with numbered steps and a cursor that points at what the voice describes. The script and the cut are code in [`video/`](video/): every line, the moment of footage it starts on and its voice are in [`video/walkthrough.json`](video/walkthrough.json).
- **Deck:** [`deck/annales-deck.pdf`](deck/annales-deck.pdf), 10 slides. The source is one HTML file, [`deck/index.html`](deck/index.html); `node scripts/deck-export.mjs` re-exports the PNGs and the PDF.
- **Write-up:** [`docs/WRITEUP.md`](docs/WRITEUP.md). Posts for X: [`docs/X_THREAD.md`](docs/X_THREAD.md).

## What's in this repo

| Path | What it holds |
|---|---|
| [`src/`](src) | The React app: the film's scenes in `components/film`, the data layer and the redesign Worker in `lib` |
| [`netlify/functions/`](netlify/functions) | `/api/cohort`, `/api/classify`, `/api/explain`, `/api/share`, `/api/health` |
| [`netlify/edge-functions/`](netlify/edge-functions) | A real 404 status for record pages that don't exist |
| [`netlify/lib/`](netlify/lib) | Database access, AI Gateway calls, the cache and the spend ledger, with their tests |
| [`netlify/database/migrations/`](netlify/database/migrations) | The schema, applied on deploy |
| [`tests/e2e/`](tests/e2e) | Playwright at 390, 768 and 1440 px, with axe |
| [`scripts/`](scripts) | Fixture recording, the public-sites bake, evidence checks, brand and deck export |
| [`video/`](video), [`deck/`](deck), [`docs/`](docs) | The submission package, as code |
| [PRD.md](PRD.md), [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md), [THREAT_MODEL.md](THREAT_MODEL.md), [REPRODUCE.md](REPRODUCE.md), [JUDGES.md](JUDGES.md), [SUBMISSION.md](SUBMISSION.md) | Product spec, design tokens, invariants and their tests, the clean-clone gate, the judges' five-minute path, and the form answers |

## License

The code is [MIT](LICENSE). The deck uses Newsreader and Public Sans under the SIL Open Font License 1.1 (licences in [`deck/fonts/`](deck/fonts)). Screenshots of public sites in the film and the deck are those sites' own Netlify deploy screenshots, shown as part of their public deploy history.
