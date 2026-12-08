# Submission form answers

Netlify Unwrapped, Week 2. The form is at netlify.com/unwrapped (you must be signed in to Netlify). It closes Mon 2026-12-14 23:59 PT, which is 2026-12-15 07:59 UTC.

Personal fields (name, email, socials) are filled in by hand on the form and are deliberately not kept here.

| Field | Answer |
|---|---|
| App name | Annales |
| One-line description (shown on the showcase) | Netlify kept every version of everything you shipped this year. Annales plays it back. |
| Theme | Year in review |
| Primitive | Netlify Database (AI Gateway is also used; see below) |
| Live site URL | https://tabula-k7r2.netlify.app |
| Test username / password | None needed. Judges sign in with their own Netlify account, so they see their own year. With no 2026 deploys, the start page plays our history, and https://tabula-k7r2.netlify.app/r/UdiTWXujBJ opens without signing in. |
| Code repo URL | Make the repository public on submission day, then paste its URL here |
| Netlify team slug | `emmanuel-chinedu-egbujor` |
| How does your app use the primitive? (upload) | A 60-second screen recording: a redesign appears with its *Written by AI* sentence, then `/api/health` shows the ledger, then the comparison returns its n from Netlify Database. Fallback: a screenshot of the primitives table on `/judges`. |

## Long answer, if the upload allows a caption

Netlify Database powers three of the film's features and keeps the fourth safe.
- **Among everyone:** your year compared with every builder who has opted in. Counts are stored under a salted hash, and no percentile is shown below 20 builders.
- **Public record pages** at `/r/<id>`.
- **AI answer cache:** each pair of screenshots is paid for once.
- **Spend ledger:** this is the safety part. It turns AI off at a ceiling before it can drain the project's credits.

The schema ships as versioned migrations applied on deploy.

AI Gateway writes one sentence for each detected redesign (a vision model reading two of Netlify's own deploy screenshots), and labels deploy titles that rules can't sort. Every number in the film is computed by code; the model only describes.

## Before pressing submit

1. Run `npm run ci:clean`, `npm run e2e` and `npm run evidence:verify`; all three must pass.
2. Check that the last production deploy happened before the deadline (judging uses that deploy).
3. Make the repository public. Confirm that `git ls-files` shows no `.env*`.
4. Open the live site in a private window and run through `JUDGES.md`.
