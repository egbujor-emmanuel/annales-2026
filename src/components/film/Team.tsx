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

export function Team({ deploys, members, accounts }: { deploys: readonly Deploy[]; members: readonly Member[]; accounts: readonly Account[] }) {
  const list = people(deploys, members)
  const teams = accounts.length
  return (
    <Chapter id="team" title="Who shipped it.">
      {list.length <= 1 ? (
        <p className="entry mt-6">
          {list.length === 1 ? `Every attributed deploy came from ${list[0].name}.` : 'Netlify didn’t record who made these deploys.'}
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
      <p className="mt-6 text-cap text-cinis">
        Across {plural(teams, 'team')} you belong to. Names come from your team’s member list and Git commits, and never leave this browser.
      </p>
    </Chapter>
  )
}
