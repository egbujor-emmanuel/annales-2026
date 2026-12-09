import { useMemo } from 'react'
import { plural } from '../../lib/chronicle'
import type { Account, Deploy, Member } from '../../lib/types'
import { Chapter } from './Chapter'

interface Person {
  name: string
  count: number
}

/** Who shipped, from deploy user ids (matched to team members) and Git committer names. Shown only in this browser. */
export function people(deploys: readonly Deploy[], members: readonly Member[]): Person[] {
  const byUser = new Map(members.filter((m) => m.user_id).map((m) => [m.user_id as string, m.full_name || 'A teammate']))
  const counts = new Map<string, number>()
  for (const d of deploys) {
    const name = d.committer?.trim() || (d.user_id ? byUser.get(d.user_id) : undefined)
    if (!name) continue
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

interface TeamProps {
  deploys: readonly Deploy[]
  members: readonly Member[]
  /** True when a team's member list didn't load, so names behind user ids can't be resolved. */
  membersFailed?: boolean
  accounts: readonly Account[]
}

export function Team({ deploys, members, membersFailed = false, accounts }: TeamProps) {
  const list = useMemo(() => people(deploys, members), [deploys, members])
  const attributed = list.reduce((sum, p) => sum + p.count, 0)
  const teams = accounts.length
  return (
    <Chapter id="team" title="Who shipped it.">
      {list.length <= 1 ? (
        <p className="entry mt-6">
          {list.length === 1
            ? attributed === deploys.length
              ? `Every deploy came from ${list[0].name}.`
              : `${list[0].name} is the only name Netlify recorded, on ${attributed.toLocaleString('en-GB')} of ${plural(deploys.length, 'deploy')}; the rest carry no name.`
            : membersFailed
              ? 'Your team’s member list didn’t load, so the names behind these deploys can’t be shown.'
              : 'Netlify didn’t record who made these deploys.'}
        </p>
      ) : (
        <ul className="mt-10 max-w-[44rem] space-y-3">
          {list.slice(0, 12).map((p) => (
            <li key={p.name} className="grid grid-cols-[1fr_5rem] items-baseline gap-4">
              <span className="truncate">{p.name}</span>
              <span className="num text-right">{p.count.toLocaleString('en-GB')}</span>
            </li>
          ))}
        </ul>
      )}
      {membersFailed && list.length > 0 && (
        <p className="mt-4 text-cap text-sil">Your team’s member list didn’t load, so deploys made from the Netlify UI or CLI may be missing from this list.</p>
      )}
      {list.length > 1 && attributed < deploys.length && (
        <p className="mt-4 text-cap text-cinis">
          Names are known for {attributed.toLocaleString('en-GB')} of {plural(deploys.length, 'deploy')}; the rest carry no name.
        </p>
      )}
      <p className="mt-6 text-cap text-cinis">
        Across {plural(teams, 'team')} you belong to. Names come from your team’s member list and Git commits, and never leave this browser.
      </p>
    </Chapter>
  )
}
