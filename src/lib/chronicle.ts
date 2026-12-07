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

/** "ahead of 71% of 143 builders" or "143 builders so far" when the cohort is too small for a percentile. */
export function cohortLine(p: { kind: 'percentile'; value: number; n: number } | { kind: 'too_few'; n: number; needed: number }): string {
  if (p.kind === 'percentile') return `ahead of ${p.value}% of ${plural(p.n, 'builder')}`
  return `${plural(p.n, 'builder')} so far; percentiles start at ${p.needed}`
}
