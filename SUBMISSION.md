# Submission form answers

Netlify Unwrapped, Track 2. The form is at [netlify.com/unwrapped/submit](https://www.netlify.com/unwrapped/submit/) (you must be signed in to Netlify). It closes Mon 2026-12-14 23:59 PT, which is 2026-12-15 07:59 UTC. Judging uses the last production deploy before that.

Personal fields (name, email, socials) are filled in by hand on the form and are deliberately not kept here.

| Field | Answer |
|---|---|
| App name | Annales |
| One-line description (shown on the showcase) | Every Netlify deploy is a dated, photographed version of your site. Annales plays your year back from them. |
| Theme | Year in review |
| Primitive | Netlify Database (AI Gateway is also used; see below) |
| Live site URL | https://annales-app.netlify.app |
| Test username / password | None needed. Judges sign in with their own Netlify account, so they see their own year. With no 2026 deploys, the start page plays real 2026 deploys of 12 public open-source sites, and https://annales-app.netlify.app/r/UdiTWXujBJ (Annales's own small build-week record) opens without signing in. |
| Code repo URL | https://github.com/egbujor-emmanuel/annales-2026 |
| Netlify team slug | `emmanuel-chinedu-egbujor` |
| How does your app use the primitive? (upload) | `submission/annales-primitives.png` (one image: a redesign Annales found, with its *Read by AI* sentence, beside a public record page kept in Netlify Database). If the field takes video files, upload `annales-walkthrough.mp4` from the release instead. |

## Long answer, if the upload allows a caption

Other year-in-review apps ask you to type your year in or read a GitHub username. Annales reads the record Netlify itself keeps: every deploy's own address, build record and screenshot. It plays your year back as a film and finds your redesigns by pixel.

Netlify Database powers three of the film's features and keeps the fourth safe:
- **Among everyone:** your year compared with every builder who has opted in. Counts are stored under a salted hash. From 20 builders it's a percentile; below that, a plain standing among the others so far.
- **Public record pages** at `/r/<id>`, with their view counts.
- **AI answer cache:** each pair of screenshots is paid for once.
- **Spend ledger:** this is the safety part. It turns AI off at a ceiling before it can drain the project's credits.

The schema ships as versioned migrations applied on deploy.

AI Gateway reads each detected redesign. A vision model picks the colour scheme and layout of two of Netlify's own deploy screenshots, and what changed most, from fixed choices, and code writes the sentence. It also labels deploy titles that rules can't sort. Every number in the film is computed by code; the model only reads.

Walkthrough video (2:11): https://github.com/egbujor-emmanuel/annales-2026/releases/tag/submission-v1
Deck: https://github.com/egbujor-emmanuel/annales-2026/blob/master/deck/annales-deck.pdf

## Before pressing submit

1. Run `npm run ci:clean`, `npm run e2e` and `npm run evidence:verify`; all three must pass.
2. Check that the last production deploy happened before the deadline (judging uses that deploy).
3. Confirm that `git ls-files` shows no `.env*`.
4. Open the live site in a private window and run through `JUDGES.md`.

## Submission-day checklist (recon §8), run 2026-12-10

| # | Check | Result |
|---|---|---|
| 1 | Re-read the rubric the judges score with | Live rules page re-read on 2026-12-10 ("Last updated: December 1, 2026"). Same three equal criteria; ties go to creativity, then primitive, then polish. Judges: Matt Biilmann and Wade Wegner. |
| 2 | Collision check on name and mechanism | Name: no other "Annales" app. Mechanism: the nearest entry, The 2026 Jury, sends Netlify deploy history as text to AI judges for a roast; it has no screenshots, redesign detection or film. Every other year-in-review entry found reads GitHub or typed answers. The difference opens the long answer. |
| 3 | Every artifact the form or rubric mentions | Live URL, repo, team slug, primitive upload (`submission/annales-primitives.png`), test-account answer. Also: walkthrough video, deck, write-up, X posts, README with architecture and proof. |
| 4 | Freeze late, not early | The form has no edit step, so it is submitted when the package is done. The live site can still take production deploys until the deadline; judging uses the last one before 07:59 UTC on Dec 15. |
| 5 | Lead with the human story | The README, video intro, deck and write-up open on "you shipped all year, Netlify photographed every deploy, nobody looks". |
| 6 | What judges see elsewhere on the platform | No public leaderboard or gallery for this event; one entry per theme. |
| 7 | Zero known overclaims | `npm test`: 174 of 174 passed (26 files) on 2026-12-10. `npm run evidence:verify`: 10 claims verified against the live site. `/api/health`: `mode: full`. The figures in the README, deck, video, write-up and X posts match. |
| 8 | A judge can run it on their own data | Yes: sign in with their own Netlify account and the film is their own year. Nothing to install. |
| 9 | Frame the problem the way the industry says it | Netlify's own idea: every deploy is immutable, with its own address. Annales reads those immutable deploys. |
| 10 | One track where the mechanism is native | Track 2, Year in review, Netlify Database (AI Gateway as the second primitive). |
