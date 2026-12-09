# Judges, start here

Five minutes, using your own Netlify account. Nothing to install.

| Time | Do this | What it shows |
|---|---|---|
| 0:00–0:30 | Open [annales-app.netlify.app](https://annales-app.netlify.app). | The reel is already playing real 2026 production deploys of 12 public open-source sites, read from Netlify's public deploy history. "Open this deploy" goes to that exact deploy's permanent address. Sign in and the reel becomes your own sites. |
| 0:30–1:00 | Press **Sign in with Netlify** and approve. | Netlify's own OAuth screen. The token stays in that browser tab. Our functions refuse any request that carries one. |
| 1:00–2:00 | Watch your sites load, then scroll. | You fly through a tunnel of your own deploy screenshots, land on the first version of your year, then your busiest site's reel, version by version. **Open this deploy** goes to that deploy's permanent address. Next, every day of your year as a calendar, with your longest run and your busiest day quoted from its commit titles. |
| 2:00–3:00 | Keep scrolling to the redesigns. | A Web Worker compared every pair of screenshots in your browser by pixel. The biggest jumps are shown before and after. A sentence marked *Written by AI* describes each one (AI Gateway, vision, cached in Netlify Database). |
| 3:00–4:00 | What you shipped, the builds that broke, who shipped it, and your first and latest versions side by side. | Deploy titles sorted by rules first, with AI Gateway labelling only the leftovers. Failed builds grouped by cause, with cancelled builds not counted. Who shipped what. Every number is computed by code, never by the model. |
| 4:00–5:00 | Press **Add my counts and compare**, then **Publish my record**. Open the `/r/…` link in a private window. | Your place among every builder who has opted in, read from Netlify Database. Builder count n is always shown, and there are no percentiles below 20. The record page is public and needs no sign-in. |

## If your account has no 2026 deploys

The start page plays public sites' real 2026 deploys, and any published `/r/…` record opens without signing in.

## Where each primitive powers a core feature

| Primitive | Feature it powers | Code |
|---|---|---|
| Netlify Database | "Among everyone" percentiles across all builders | [`netlify/lib/services.ts`](netlify/lib/services.ts) `submitCohort` |
| Netlify Database | Public record pages `/r/<id>` with view counts | `createShare`, `readShare` |
| Netlify Database | AI answer cache, so a screenshot pair is never paid for twice | [`netlify/lib/cache.ts`](netlify/lib/cache.ts) |
| Netlify Database | Spend ledger that pauses AI before it can drain the project's credits | [`netlify/lib/ledger.ts`](netlify/lib/ledger.ts) |
| AI Gateway | One-sentence vision explanation of each detected redesign | [`netlify/lib/ai.ts`](netlify/lib/ai.ts) `explain` |
| AI Gateway | Typed labels for deploy titles the rules can't sort | [`netlify/lib/ai.ts`](netlify/lib/ai.ts) `classify` |

Schema and migrations: [`netlify/database/migrations`](netlify/database/migrations). Invariants, each mapped to a test: [THREAT_MODEL.md](THREAT_MODEL.md).

## Check it yourself

- `GET /api/health` reports the AI mode and spend against its ceiling.
- [`/llms.txt`](https://annales-app.netlify.app/llms.txt) describes the app for AI agents.
- [REPRODUCE.md](REPRODUCE.md) runs the full gate from a clean clone.
