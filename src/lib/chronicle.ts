const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "14 March", in the visitor's local calendar (offset in minutes east of UTC). */
export function dayMonth(iso: string, offsetMinutes: number): string {
  const d = new Date(Date.parse(iso) + offsetMinutes * 60_000)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}

export function monthName(index: number): string {
  return MONTHS[index] ?? '—'
}

export function shortMonth(index: number): string {
  return SHORT[index] ?? '—'
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`
}

/** Deploy titles are commit messages: keep the first line, trim, cap, and never invent one. */
export function cleanTitle(title: string | null): string | null {
  const first = (title ?? '').split('\n')[0].trim()
  if (!first) return null
  return first.length > 90 ? `${first.slice(0, 89)}…` : first
}

/** The chronicle entry for one coat on the board. */
export function entryFor(
  d: { createdAt: string; title: string | null; state: string; context: string },
  offsetMinutes: number,
  who: 'you' | 'we' = 'you',
): string {
  const when = dayMonth(d.createdAt, offsetMinutes)
  const title = cleanTitle(d.title)
  if (d.state === 'error') return title ? `On ${when} “${title}” failed to build.` : `On ${when} a build failed.`
  const what = d.context === 'production' ? 'shipped' : 'previewed'
  return title ? `On ${when} ${who} ${what} “${title}”.` : `On ${when} ${who} ${what} a new version.`
}

/**
 * "ahead of 71% of 143 builders" from 20 builders up. Below that, a plain standing among the others so far:
 * "more than 2 of the 3 others so far, fewer than 1". The visitor is counted in n, never in below or above.
 */
export function cohortLine(
  p: { kind: 'percentile'; value: number; n: number } | { kind: 'too_few'; n: number; needed: number; below: number; above: number },
): string {
  if (p.kind === 'percentile') return `ahead of ${p.value}% of ${plural(p.n, 'builder')}`
  const others = p.n - 1
  if (others <= 0) return 'you’re the first builder here, so there’s no one to compare with yet'
  const same = Math.max(0, others - p.below - p.above)
  const group = others === 1 ? 'the one other builder so far' : `the ${others} other builders so far`
  const parts = [
    ...(p.below > 0 ? [`more than ${p.below}`] : []),
    ...(p.above > 0 ? [`fewer than ${p.above}`] : []),
    ...(same > 0 ? [`level with ${same}`] : []),
  ]
  // Name the group once, after the first part: "more than 2 of the 3 other builders so far, fewer than 1".
  if (parts.length === 1 && (p.below === others || p.above === others || same === others)) {
    const verb = p.below === others ? 'more than' : p.above === others ? 'fewer than' : 'level with'
    return `${verb} ${others === 1 ? group : `all ${group.slice(4)}`}`
  }
  return [`${parts[0]} of ${group}`, ...parts.slice(1)].join(', ')
}

/** The cohort act's "for scale" line: the visitor's production deploys against the public reference sites. */
export function referenceLine(
  production: number,
  r: { below: number; n: number; quietest: { site: string; count: number }; busiest: { site: string; count: number } },
): string {
  const made = `you made ${plural(production, 'production deploy')} this year`
  const range = `between ${r.quietest.count.toLocaleString('en-GB')} (${r.quietest.site}) and ${r.busiest.count.toLocaleString('en-GB')} (${r.busiest.site})`
  const sites = `${r.n} public open-source sites on the start page`
  if (r.below === 0) return `For scale: ${made}. None of the ${sites} made fewer; they made ${range}.`
  if (r.below === r.n) return `For scale: ${made}, more than all ${sites}. They made ${range}.`
  return `For scale: ${made}, more than ${r.below} of the ${sites}. They made ${range}.`
}
