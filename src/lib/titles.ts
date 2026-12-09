import type { TitleLabel } from './types'

interface Rule {
  label: TitleLabel
  test: RegExp
}

// Order matters: the first matching rule wins.
const RULES: Rule[] = [
  { label: 'revert', test: /^revert\b/i },
  { label: 'merge', test: /^merge (pull request|branch|remote)/i },
  { label: 'dependency', test: /^(bump\s+\S+\s+from\b|(chore|build|fix)\(deps(-dev)?\)|update dependency\b)/i },
  { label: 'feature', test: /^feat(\(.+?\))?!?:/i },
  { label: 'fix', test: /^(fix(\(.+?\))?!?:|hotfix\b|bugfix\b)/i },
  { label: 'content', test: /^(docs?(\(.+?\))?:|content(\(.+?\))?:|copy(\(.+?\))?:)/i },
  { label: 'chore', test: /^(chore|ci|build|refactor|style|test|perf)(\(.+?\))?!?:/i },
]

/** Cheap deterministic label for conventional titles. Null means "ask the model". */
export function preClassify(title: string | null): TitleLabel | null {
  const t = title?.trim()
  if (!t) return null
  return RULES.find((r) => r.test.test(t))?.label ?? null
}

/** Distinct titles the rules couldn't place, most frequent first, so the model's answers cover the most deploys. */
export function titlesToAsk(titles: readonly string[], pre: readonly (TitleLabel | null)[], known: ReadonlyMap<string, TitleLabel>, max: number): string[] {
  const freq = new Map<string, number>()
  titles.forEach((t, i) => {
    if (pre[i] === null && !known.has(t)) freq.set(t, (freq.get(t) ?? 0) + 1)
  })
  return [...freq.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, max).map(([t]) => t)
}
