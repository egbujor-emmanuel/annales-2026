// Checks every claim in evidence/claims.json: its files and tests exist, and its live checks pass.
// Usage: node scripts/verify-evidence.mjs [--offline]
import { existsSync, readFileSync } from 'node:fs'

const { site, claims } = JSON.parse(readFileSync('evidence/claims.json', 'utf8'))
const offline = process.argv.includes('--offline')
const failures = []

async function checkLive(id, check) {
  const res = await fetch(new URL(check.path, site), {
    method: check.method ?? 'GET',
    headers: { 'content-type': 'application/json', ...(check.headers ?? {}) },
    body: check.body ? JSON.stringify(check.body) : undefined,
  })
  const want = check.status ?? 200
  if (res.status !== want) return failures.push(`${id}: ${check.path} returned ${res.status}, expected ${want}`)
  if (!check.expect && !check.expectPositive) return
  const json = await res.json()
  for (const [key, value] of Object.entries(check.expect ?? {})) {
    if (json[key] !== value) failures.push(`${id}: ${check.path} ${key} = ${JSON.stringify(json[key])}, expected ${JSON.stringify(value)}`)
  }
  if (check.expectPositive && !(json[check.expectPositive] > 0)) failures.push(`${id}: ${check.path} ${check.expectPositive} is not positive`)
}

for (const c of claims) {
  for (const f of [...(c.files ?? []), ...(c.tests ?? [])]) if (!existsSync(f)) failures.push(`${c.id}: missing ${f}`)
  if (!offline) for (const check of c.live ?? []) await checkLive(c.id, check).catch((e) => failures.push(`${c.id}: ${check.path} ${e.message}`))
}

if (failures.length > 0) {
  console.error(`${failures.length} evidence check(s) failed:\n- ${failures.join('\n- ')}`)
  process.exit(1)
}
console.log(`${claims.length} claims verified${offline ? ' (files only)' : ' against ' + site}`)
