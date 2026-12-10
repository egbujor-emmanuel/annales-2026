# X posts for Annales

Written for builders on X who deploy to Netlify. Post from your own account after the form is submitted. Attach the walkthrough video (or the GIF/still noted per post) where marked. Tagging @Netlify is optional; the rules don't require it.

## Option A: thread (6 posts)

**1** (attach the walkthrough video)
Every time you deploy to Netlify, it keeps a dated screenshot of how your site looked.

Nobody ever looks at them.

I built Annales for Netlify Unwrapped. Sign in and it plays your year back from those deploys, as a short film.
https://annales-app.netlify.app

**2** (attach deck/img/redesign.jpg)
It finds your redesigns on its own. A Web Worker compares every version of your busiest site with the one before it, pixel by pixel, in your browser.

The biggest jumps are shown before and after, and AI Gateway reads what changed.

**3**
The model never writes a number. A vision model picks each version's colour scheme and layout from fixed choices, code writes the sentence, and the answer is cached in Netlify Database so the same pair is never paid for twice.

Counts, streaks and rankings are plain code.

**4** (attach deck/img/heavy.jpg)
Then a calendar of every day you shipped, what you shipped (features, fixes, content), the builds that broke and the deploy that fixed them, and your first and latest versions side by side.

Tested on an account with 4,269 deploys. It paces itself under Netlify's rate limit.

**5**
Your token stays in your browser tab. Annales's own functions refuse any request that carries one, and that rule has its own tests.

Netlify only keeps deploys for each site's retention period, so the film says where your record starts instead of pretending it's the whole year.

**6**
Opt in and your year sits beside every other builder who has used it, stored in Netlify Database. Percentiles start at 20 builders; below that it tells you how many are ahead and behind.

Code: https://github.com/egbujor-emmanuel/annales-2026

## Option B: single post

Netlify keeps a dated screenshot of every deploy you make. Annales plays your 2026 back from them: a film of your sites, the redesigns it found by pixel (read by AI Gateway), every day you shipped, and the builds that broke. Your token never leaves your browser.

https://annales-app.netlify.app

## Notes

- Every figure here matches the README and `evidence/claims.json`. If a number changes, change it in all three.
- Don't add a request for testers or feedback. The link is the call to action.
