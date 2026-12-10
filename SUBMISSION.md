# Submission form answers

Netlify Unwrapped, Week 2. The form is at netlify.com/unwrapped (you must be signed in to Netlify). It closes Mon 2026-12-14 23:59 PT, which is 2026-12-15 07:59 UTC.

Personal fields (name, email, socials) are filled in by hand on the form and are deliberately not kept here.

| Field | Answer |
|---|---|
| App name | Annales |
| One-line description (shown on the showcase) | Every Netlify deploy is a dated, photographed version of your site. Annales plays your year back from them. |
| Theme | Year in review |
| Primitive | Netlify Database (AI Gateway is also used; see below) |
| Live site URL | https://annales-app.netlify.app |
| Test username / password | None needed. Judges sign in with their own Netlify account, so they see their own year. With no 2026 deploys, the start page plays real 2026 deploys of 12 public open-source sites, and https://annales-app.netlify.app/r/UdiTWXujBJ (Annales’s own small build-week record) opens without signing in. |
| Code repo URL | Make the repository public on submission day, then paste its URL here |
| Netlify team slug | `emmanuel-chinedu-egbujor` |
| How does your app use the primitive? (upload) | A 60-second screen recording: a redesign appears with its *Read by AI* sentence, then `/api/health` shows the ledger, then the comparison returns its n from Netlify Database. Fallback: a screenshot of the primitives table on `/judges`. |

## Long answer, if the upload allows a caption

Netlify Database powers three of the film's features and keeps the fourth safe.
- **Among everyone:** your production deploys against the public sites on the start page whose kept record covers the same days, then your year compared with every builder who has opted in. Counts are stored under a salted hash. From 20 builders it’s a percentile; below that, a plain standing among the others so far.
- **Public record pages** at `/r/<id>`.
- **AI answer cache:** each pair of screenshots is paid for once.
- **Spend ledger:** this is the safety part. It turns AI off at a ceiling before it can drain the project's credits.

The schema ships as versioned migrations applied on deploy.

AI Gateway reads each detected redesign (a vision model picks the colour scheme and layout of two of Netlify's own deploy screenshots, and what changed most, from fixed choices, and code writes the sentence), and labels deploy titles that rules can't sort. Every number in the film is computed by code; the model only reads.

## Before pressing submit

1. Run `npm run ci:clean`, `npm run e2e` and `npm run evidence:verify`; all three must pass.
2. Check that the last production deploy happened before the deadline (judging uses that deploy).
3. Make the repository public. Confirm that `git ls-files` shows no `.env*`.
4. Open the live site in a private window and run through `JUDGES.md`.
