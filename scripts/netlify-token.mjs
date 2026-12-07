// Local scripts call the Netlify API through the CLI's own login (`netlify api`), so no token is ever handled here.
import { execSync } from 'node:child_process'

const quote = (s) => `"${s.replace(/"/g, '\\"')}"`

export function api(method, data) {
  if (!/^[A-Za-z]+$/.test(method)) throw new Error('bad method')
  const cmd = `netlify api ${method}${data ? ` --data ${quote(JSON.stringify(data))}` : ''}`
  return JSON.parse(execSync(cmd, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }))
}
