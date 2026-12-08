# Annales

**Netlify kept every version of everything you shipped this year. Annales plays it back.**

[Live app](https://tabula-k7r2.netlify.app) · [Judges, start here](https://tabula-k7r2.netlify.app/judges) · [How it works](https://tabula-k7r2.netlify.app/how) · [Threat model](THREAT_MODEL.md)

## How to test (2 minutes, no setup)

Your own Netlify account is the test account. There's nothing to install and no keys to paste.

| Step | What to do | What you should see |
|---|---|---|
| 1 | Open [tabula-k7r2.netlify.app](https://tabula-k7r2.netlify.app) | The board already playing: Annales's own build history, one real deploy screenshot per coat |
| 2 | Press **Sign in with Netlify** and approve | You're back on `/year`, and your sites load one by one |
| 3 | Scroll | Your busiest site repaints itself through the year, one deploy at a time |
| 4 | Keep scrolling | The redesigns, with a one-line AI description each, then what you shipped, the builds that failed, your team |
| 5 | Press **Add my counts and compare**, then **Publish my record** | Your place among other builders (with n), and a public `/r/<id>` page to open in a private window |

No deploys in 2026? The start page plays our own history, and any published record page opens without signing in.

Run it locally:

```bash
npm install
npm test                 # unit and integration tests (the database tests start a real local Postgres)
npm run build
netlify serve --port 8888   # production build with functions; sign-in works on localhost:8888
npm run e2e              # Playwright at 390, 768 and 1440 px, with axe
```

## What it does

Every Netlify deploy is immutable. It keeps its own address, its build record and a screenshot of how the site looked. Annales reads that record for this year and turns it into a short film:

1. **The time-lapse.** Your busiest site, every production deploy screenshot laid over the last like fresh whitewash, scrubbed by scroll.
2. **The redesigns.** A Web Worker compares every pair of screenshots in your browser and stops on the biggest visual changes. A vision model describes each one in a sentence. Every version still opens at its own permanent address.
3. **What you shipped.** Deploy titles sorted into features, fixes, content and the rest (rules first, then AI for the leftovers); the busiest month; deploys between midnight and 5 a.m.; build hours; deploys made by Netlify Agent Runners.
4. **The hard ones.** Failed builds grouped by cause, and the longest losing streak before a build finally shipped. Cancelled builds aren't counted as failures.
5. **Your team.** Who shipped what, from your team's member list and Git committers. Names never leave the browser.
6. **Among everyone.** An opt-in comparison with every builder who has used Annales, with n always shown and no percentile below 20 builders.
7. **Your record.** An opt-in public page with the time-lapse, the redesigns and your totals.

## Why Netlify Database and AI Gateway are essential

- **Netlify Database** holds the cohort that makes "among everyone" possible, the AI answer cache that keeps each screenshot pair from being paid for twice, the record pages, and the spend ledger that switches AI off before it can drain the project. Four tables, versioned migrations in [`netlify/database/migrations`](netlify/database/migrations). Without it there's no comparison, no sharing and no safe AI.
- **AI Gateway** gives one-sentence vision explanations of each redesign and typed labels for deploy titles the rules can't sort (`gpt-5.4-nano`, structured output). The model never computes a number: counts, streaks, percentiles and the redesign ranking are deterministic code.

## Architecture

```
Browser (React 19, GSAP + ScrollTrigger, Lenis)
 ├─ api.netlify.com           ← OAuth token held in this tab only; paced reads of teams, sites, deploys
 ├─ screenshot CDN → Worker   ← perceptual diff, 48×30 grayscale, 0 credits
 └─ /api/* Netlify Functions  ← never receive the token (they refuse one)
      ├─ POST /api/cohort     8 counts → Netlify Database → percentiles (n ≥ 20)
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
| AI Gateway and Netlify Database work in production | [`/api/health`](https://tabula-k7r2.netlify.app/api/health) reports `mode: full` and the AI spend recorded in the ledger. A record published from Annales's own year: [`/r/UdiTWXujBJ`](https://tabula-k7r2.netlify.app/r/UdiTWXujBJ) |

## Image credits

The photographs of Pompeii's painted notices are self-hosted copies, resized and cropped, of files on Wikimedia Commons:

- [Election notices, house of Julius Polybius](https://commons.wikimedia.org/wiki/File:Pompeia-ViaAbundancia-propagandaElectoral-5445.jpg), photo by Amadalvarez, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
- [Notice outside Asellina's tavern](https://commons.wikimedia.org/wiki/File:Propaganda_Pompei.jpg), photo by Marco Ebreo, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); the resized copy is shared under the same licence
- [Via dell'Abbondanza with painted notices](https://commons.wikimedia.org/wiki/File:Pompei,_iscrizioni_in_Via_dell%27Abbondanza_(dipinto).jpg), painting by an unknown artist, public domain
