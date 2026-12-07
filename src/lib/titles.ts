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
