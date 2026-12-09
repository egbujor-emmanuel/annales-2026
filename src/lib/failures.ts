import type { Deploy } from './types'

/** Netlify reports cancelled and skipped builds with state "error"; they aren't failures. */
const CANCELLED = /cancel|skipped|no content change|superseded/i

export function isCancelled(d: Pick<Deploy, 'state' | 'error_message'>): boolean {
  return d.state === 'error' && CANCELLED.test(d.error_message ?? '')
}

export function isFailure(d: Pick<Deploy, 'state' | 'error_message'>): boolean {
  return d.state === 'error' && !isCancelled(d)
}

export type FailureCause = 'dependencies' | 'plugin' | 'functions' | 'missing_dir' | 'timeout' | 'build_command' | 'other' | 'unrecorded'

/** Ordered: the first match wins, so specific stages beat the generic "non-zero exit code". */
const RULES: readonly [FailureCause, RegExp][] = [
  ['dependencies', /install(ing)? dependencies|dependency_installation|npm err|lockfile|yarn install|pnpm install|could not resolve/i],
  ['plugin', /plugin/i],
  ['functions', /bundl\w* functions?|function bundling|edge functions?/i],
  ['missing_dir', /(publish|deploy) director\w* .*(does not exist|not found|missing)|does not exist/i],
  ['timeout', /timed? ?out|time limit|exceeded the maximum/i],
  ['build_command', /non-zero exit code|build script|command failed|exit code|build failed/i],
]

export const CAUSE_TEXT: Record<FailureCause, string> = {
  dependencies: 'Dependencies didn’t install',
  plugin: 'A build plugin failed',
  functions: 'A function didn’t bundle',
  missing_dir: 'The publish folder was missing',
  timeout: 'The build ran out of time',
  build_command: 'The build command failed',
  other: 'Other errors',
  unrecorded: 'Netlify recorded no reason',
}

/** A failure with no message is its own group: lumping it into "Other errors" would claim a reason we don't have. */
export function causeOf(message: string | null): FailureCause {
  const text = (message ?? '').trim()
  if (!text) return 'unrecorded'
  return RULES.find(([, re]) => re.test(text))?.[0] ?? 'other'
}

export interface CauseGroup {
  cause: FailureCause
  count: number
  example: string | null
}

/** Real failures grouped by cause, largest first. */
export function groupFailures(deploys: readonly Deploy[]): CauseGroup[] {
  const groups = new Map<FailureCause, CauseGroup>()
  for (const d of deploys) {
    if (!isFailure(d)) continue
    const cause = causeOf(d.error_message)
    const prev = groups.get(cause)
    groups.set(cause, { cause, count: (prev?.count ?? 0) + 1, example: prev?.example ?? d.error_message })
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || a.cause.localeCompare(b.cause))
}

/** Deploys that reached an outcome. In-flight states (new, uploading, building, processing) aren't history yet. */
export function isFinished(d: Pick<Deploy, 'state'>): boolean {
  return d.state === 'ready' || d.state === 'error'
}
