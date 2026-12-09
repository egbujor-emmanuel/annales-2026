import type { ReferenceComparison } from './window'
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
/** The visitor's production deploys beside the public reference sites', counted over the same days. */
export function referenceLine(c: ReferenceComparison): string | null {
  if (c.sites.length === 0) return null
  const day = (iso: string): string => dayMonth(`${iso}T12:00:00Z`, 0)
  const quietest = c.sites[0]
  const busiest = c.sites[c.sites.length - 1]
  const n = c.sites.length
  const below = c.sites.filter((s) => s.count < c.mine).length
  const made = `For scale: from ${day(c.from)} to ${day(c.to)} you made ${plural(c.mine, 'production deploy')}`
  const sites = `${n} public open-source ${n === 1 ? 'site' : 'sites'} on the start page`
  const range =
    n === 1
      ? `it made ${quietest.count.toLocaleString('en-GB')}`
      : `they made between ${quietest.count.toLocaleString('en-GB')} (${quietest.site}) and ${busiest.count.toLocaleString('en-GB')} (${busiest.site})`
  const standing =
    below === 0
      ? `${made}. Over the same days, none of the ${sites} made fewer; ${range}.`
      : below === n
        ? `${made}, more than all ${sites} over the same days. ${range.charAt(0).toUpperCase()}${range.slice(1)}.`
        : `${made}, more than ${below} of the ${sites} over the same days. ${range.charAt(0).toUpperCase()}${range.slice(1)}.`
  const leftOut =
    c.leftOut === 0
      ? ''
      : ` ${c.leftOut === 1 ? 'One more site is' : `${c.leftOut} more sites are`} left out because Netlify’s public record of ${c.leftOut === 1 ? 'it' : 'them'} starts later.`
  return standing + leftOut
}
