# Annales: your year on Netlify, played back

Netlify keeps every deploy you make. Each one stays at its own address, with its build record and a screenshot of how the site looked that day. Over a year that adds up to a dated, photographed history of everything you shipped, and almost nobody ever looks at it.

Every other year-in-review asks you to type your year in, or reads a GitHub username. Annales reads the record Netlify already keeps and plays it back as a short film you scroll through.

## What you see

Sign in with Netlify and your sites load one by one. Then:

- You fly through a tunnel of your own deploy screenshots and land on the first version of the year Netlify still keeps.
- Your busiest photographed site plays as a reel, version by version. Each frame opens at that deploy's own address.
- Every day of the year appears as a calendar, with your longest run and your busiest day quoted from its real commit titles.
- The redesigns, found automatically and described in one line each.
- What you shipped (features, fixes, content), the builds that failed grouped by cause, and the deploy that got it building again.
- Who shipped what, then your first and latest versions side by side.
- An opt-in comparison with every other builder, and a public record page you can share.

## How the redesigns are found

A Web Worker in your browser shrinks up to 160 of your busiest site's screenshots to 48 by 30 grayscale pixels and compares each one with the one before it. The biggest jumps, kept apart from each other, are the redesigns. This step costs nothing and sends nothing anywhere.

For each redesign, AI Gateway sends both screenshots to a vision model. The model doesn't write prose. It picks each version's colour scheme and layout, and what changed most, from fixed lists, and code turns those choices into a sentence marked *Read by AI*. So the model can't invent something that isn't on the page.

## What Netlify Database does

Four tables, created by versioned migrations:

- **Cohort:** your counts, stored under a salted hash, set against every builder who opted in. From 20 builders it's a percentile; below that, a plain standing, with the number of builders always shown.
- **Records:** the public `/r/<id>` pages and their view counts.
- **AI cache:** each screenshot pair and each title is paid for once.
- **Spend ledger:** AI switches off at a fixed ceiling before it can drain the project's credits, and failed calls are charged to the ledger too.

## Honest by design

- Your Netlify token stays in your browser tab. Annales's functions refuse any request that carries one, and that rule has its own tests.
- Netlify deletes old deploys after each site's retention period (this team's Free sites report 90 days). The film says where your record starts.
- Every count, streak and ranking is computed by code. Unknown values show an em dash, never a guess.

## Built to survive real accounts

Reads are paced under Netlify's rate limit, results load progressively, and every request has a timeout. It was tested on an account with 4,269 deploys across 6 sites.

## Try it

- Live: https://annales-app.netlify.app
- Judges, start here: https://annales-app.netlify.app/judges
- Code: https://github.com/egbujor-emmanuel/annales-2026
