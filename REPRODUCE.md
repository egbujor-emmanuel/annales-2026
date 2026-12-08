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
