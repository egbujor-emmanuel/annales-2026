# Reproduce

Requirements: Node 22+, the Netlify CLI (`npm i -g netlify-cli`), and Google Chrome for the browser tests.

## Clean-clone gate

```bash
git clone <this repo> annales && cd annales
npm run ci:clean      # npm ci, strict typecheck, unit and integration tests, production build
```

The integration tests in `netlify/lib/services.test.ts` start a real local Postgres through `@netlify/database-dev` and apply the migrations from `netlify/database/migrations`. They need no network and no keys.

## Browser tests

```bash
npm run e2e           # Playwright at 390, 768 and 1440 px, axe on the start page
```

`netlify serve --port 8888` starts automatically and serves the production build with its functions. Netlify's API is replayed from responses recorded from our own account (`tests/e2e/fixtures/netlify.json`, with names and emails removed). The tests check, among other things, that the token never reaches `/api/*` and that the real redesign in those screenshots is found.

Full-page captures for visual review:

```bash
SHOTS=1 npx playwright test tests/e2e/screens.spec.ts
```

The captures are written to `test-results/screens/`.

## Run it against your own account

```bash
netlify serve --port 8888
```

Open `http://localhost:8888`. Sign-in uses a separate OAuth client registered for `localhost:8888`. Locally there is no database and no AI Gateway, but the film still plays. After an 8-second database timeout, the comparison and record buttons say the request didn't go through, and AI text shows as paused.

## Regenerate the recorded data

```bash
node scripts/bake-own-year.mjs        # start-page demo from Annales's own deploys
node scripts/record-fixtures.mjs      # e2e fixtures; strips names and emails
```

Both read through `netlify api`, using the CLI's own login.

## Deploy your own copy

1. Create a Netlify project from this repo on a credit-based plan. Netlify Database is provisioned because `@netlify/database` is a dependency, and the migrations in `netlify/database/migrations` apply on deploy. AI Gateway turns on after the first production deploy and sets `OPENAI_BASE_URL` and its key for the functions by itself.
2. Set `COHORT_SALT` in the project's environment variables to a long random string. Counts in the comparison are stored under a hash salted with it; without it, `/api/cohort` answers 503. Optionally set `AI_CEILING_MICRO_USD` (default `300000`, which is $0.30) to change the AI spend ceiling.
3. Register a Netlify OAuth application (User settings, Applications, OAuth) with the redirect URI `https://<your-site>/year`, and add your origin and its client id to `CLIENTS` in `src/lib/config.ts`. Netlify accepts exactly one redirect URI per application.

`.env.example` lists the same variables.
