import { useCallback, useMemo, useState } from 'react'
import { Board } from '../components/Board'
import { Masthead } from '../components/Masthead'
import type { Tick } from '../components/Ruler'
import { Cohort } from '../components/film/Cohort'
import { HardOnes } from '../components/film/HardOnes'
import { RecordChapter } from '../components/film/Record'
import { Redesigns } from '../components/film/Redesigns'
import { Shipped } from '../components/film/Shipped'
import { Team } from '../components/film/Team'
import { TimeLapse } from '../components/film/TimeLapse'
import { useRedesigns } from '../hooks/useRedesigns'
import { useYear, type YearState } from '../hooks/useYear'
import { dayMonth, plural } from '../lib/chronicle'
import { screenshotUrl, type SharePayload } from '../lib/contract'
import { isFailure } from '../lib/failures'
import type { LoadState, SiteYear } from '../lib/loader'
import { coatsFrom, sample } from '../lib/timeline'
import type { Member } from '../lib/types'
import { summarizeYear } from '../lib/year'
import { useReducedMotion, useSmoothScroll } from '../motion'
import { SignInButton } from './Home'

const YEAR = new Date().getFullYear()
const OFFSET = -new Date().getTimezoneOffset()
const MAX_COATS = 160
const MIN_PRODUCTION_COATS = 4
const SHARE_FRAMES = 24

const SIGNED_OUT_TEXT: Record<string, string> = {
  denied: 'You cancelled the sign-in on Netlify, so nothing was read.',
  state_mismatch: 'That sign-in didn’t start on this page, so Annales ignored it. Sign in again from here.',
  malformed: 'Netlify returned something Annales couldn’t use. Sign in again.',
  expired: 'Your Netlify sign-in has ended. Sign in again to continue.',
}

function SignedOut({ reason }: { reason?: string }) {
  return (
    <main className="mx-auto max-w-[1280px] px-4 pb-24 pt-16 sm:px-8">
      <p className="t-year">{YEAR}</p>
      <p className="measure mt-8">{reason ? SIGNED_OUT_TEXT[reason] : 'Sign in with Netlify to play back your year.'}</p>
      <div className="mt-8">
        <SignInButton />
      </div>
    </main>
  )
}

function Opening({ load, latest }: { load: LoadState | null; latest: SiteYear | undefined }) {
  const coats = useMemo(() => (latest ? coatsFrom(latest.deploys, { productionOnly: false }) : []), [latest])
  const deploys = load ? load.siteYears.reduce((n, s) => n + s.deploys.length, 0) : 0
  let status = 'Asking Netlify for your teams…'
  if (load?.phase === 'sites') status = 'Listing your sites…'
  if (load?.phase === 'deploys') status = `Reading ${load.sitesRead} of ${load.sitesPlanned} sites active this year. ${plural(deploys, 'deploy')} so far.`
  // Pages arrive newest first, so the oldest coat read so far walks the board back through the year.
  const oldest = coats[0]
  const reading = load?.reading && oldest ? `${load.reading.site.name}: back to ${dayMonth(oldest.createdAt, OFFSET)}.` : null
  return (
    <main className="mx-auto grid max-w-[1280px] grid-cols-1 gap-x-6 gap-y-10 px-4 pb-24 pt-12 sm:px-8 md:grid-cols-12">
      <div className="md:col-span-5">
        <p className="t-year">{YEAR}</p>
        <p className="mt-8 measure" role="status" aria-live="polite">
          {status}
        </p>
        {reading && <p className="entry mt-4">{reading}</p>}
      </div>
      <div className="md:col-span-7">
        <div className="p-[10px]">
          <Board coats={coats} index={0} offsetMinutes={OFFSET} />
        </div>
      </div>
    </main>
  )
}

function Film({ load, members, complete, onSignOut }: { load: LoadState; members: Member[]; complete: boolean; onSignOut: () => void }) {
  const reduced = useReducedMotion()
  useSmoothScroll(!reduced)
  // The time-lapse is pinned to a site by id, so sites streaming in later never yank it away mid-film.
  // It opens on the busiest site read so far that actually has screenshots.
  const [siteId, setSiteId] = useState(() => (load.siteYears.find((s) => coatsFrom(s.deploys, { productionOnly: false }).length > 0) ?? load.siteYears[0])?.site.id ?? null)
  const [lines, setLines] = useState<Record<string, string | null>>({})
  const onLines = useCallback((l: Record<string, string | null>) => setLines(l), [])

  const siteYears = load.siteYears
  const main = siteYears.find((s) => s.site.id === siteId) ?? siteYears[0]
  const allDeploys = useMemo(() => siteYears.flatMap((s) => s.deploys), [siteYears])
  const summary = useMemo(() => summarizeYear(allDeploys, YEAR, OFFSET), [allDeploys])
  const sites = useMemo(() => new Map(siteYears.map((s) => [s.site.id, s.site])), [siteYears])

  const { coats, ticks, sourceCount, previewsIncluded } = useMemo(() => {
    const deploys = main?.deploys ?? []
    const prod = coatsFrom(deploys, { productionOnly: true })
    const usePreviews = prod.length < MIN_PRODUCTION_COATS
    const chosen = usePreviews ? coatsFrom(deploys, { productionOnly: false }) : prod
    const t: Tick[] = deploys.map((d) => ({ id: d.id, createdAt: d.created_at, failed: isFailure(d) }))
    return { coats: sample(chosen, MAX_COATS), ticks: t, sourceCount: chosen.length, previewsIncluded: usePreviews }
  }, [main])
  const redesigns = useRedesigns(coats)
  const redesignsSettled = redesigns.status === 'done' || redesigns.status === 'unsupported' || redesigns.status === 'failed'
  // Comparing needs a real redesign count; until detection finishes there isn't one to send.
  const cohortWaiting = !complete
    ? 'Waiting for the rest of your sites, so the counts you send are final…'
    : redesigns.status === 'done' ? null : redesigns.status === 'unsupported' || redesigns.status === 'failed' ? 'The screenshot comparison didn’t finish, so there’s no redesign count to send.' : 'Waiting for the redesign count…'
  const siteSummary = useMemo(() => summarizeYear(main?.deploys ?? [], YEAR, OFFSET), [main])

  const share: SharePayload | null = useMemo(() => {
    if (!main || coats.length === 0 || !/^[a-z0-9-]{1,63}$/.test(main.site.name)) return null
    const byId = new Map(coats.map((c) => [c.id, c]))
    const ok = (u: string): boolean => screenshotUrl.safeParse(u).success
    // A record is about one site, so its totals are that site's, not the whole account's.
    return {
      year: YEAR,
      siteName: main.site.name,
      total: siteSummary.total,
      production: siteSummary.production,
      failed: siteSummary.failed,
      activeDays: siteSummary.activeDays,
      busiestMonth: siteSummary.busiestMonth ? siteSummary.busiestMonth.month + 1 : null,
      longestFailStreak: siteSummary.longestFailStreak?.count ?? 0,
      frames: sample(coats, SHARE_FRAMES)
        .map((c) => c.screenshot)
        .filter(ok),
      redesigns:
        redesigns.status === 'done'
          ? redesigns.redesigns.flatMap((r) => {
              const before = byId.get(r.beforeId)
              const after = byId.get(r.afterId)
              return before && after && ok(before.screenshot) && ok(after.screenshot)
                ? [{ before: before.screenshot, after: after.screenshot, dateIso: after.createdAt, line: lines[after.id] ?? null }]
                : []
            })
          : [],
    }
  }, [main, coats, siteSummary, redesigns, lines])

  if (siteYears.length === 0) {
    return (
      <main className="mx-auto max-w-[1280px] px-4 pb-24 pt-16 sm:px-8">
        <p className="t-year">{YEAR}</p>
        <p className="entry mt-8">Your sites had no deploys in {YEAR} yet.</p>
        <p className="measure mt-4 text-cinis">
          Annales read {plural(load.sitesActive, 'site')} touched this year out of {plural(load.sitesTotal, 'site')}. Ship something and come back: every deploy
          becomes a coat on the board.
        </p>
      </main>
    )
  }

  const picker =
    siteYears.length > 1 ? (
      <label className="flex items-center gap-3 text-cap">
        <span className="text-cinis">Site</span>
        <select className="min-h-[44px] rounded-[3px] bg-calx-old px-3 text-body" value={main.site.id} onChange={(e) => setSiteId(e.target.value)}>
          {siteYears.map((s) => (
            <option key={s.site.id} value={s.site.id}>
              {s.site.name} ({s.deploys.length})
            </option>
          ))}
        </select>
      </label>
    ) : null

  const capped = load.sitesActive > load.sitesPlanned
  // Sites touched this year whose only deploys were cancelled, skipped or still building.
  const unfinished = Math.max(0, load.sitesRead - load.sitesSkipped - load.sitesFailed - siteYears.length)
  const opening =
    siteYears.length > 1
      ? `You deployed ${plural(summary.total, 'time')} across ${plural(siteYears.length, 'site')}. ${siteYears[0].site.name} got the most.`
      : load.sitesActive === 1
        ? `You deployed ${plural(summary.total, 'time')} this year, all to ${siteYears[0].site.name}.`
        : `You deployed ${plural(summary.total, 'time')} this year. ${siteYears[0].site.name} is the only site with finished builds Annales could read.`
  return (
    <main>
      <section aria-labelledby="opening" className="mx-auto max-w-[1280px] px-4 pt-12 sm:px-8">
        <h1 id="opening" className="t-year text-minium">
          {YEAR}
        </h1>
        <p className="entry mt-8 !max-w-[40ch]">
          {opening}
        </p>
        {!complete && (
          <p className="mt-4 text-cap text-cinis" role="status">
            Still reading: {load.sitesRead} of {plural(load.sitesPlanned, 'site')} so far. The counts below grow as the rest arrive.
          </p>
        )}
        {complete && load.phase !== 'done' && (
          <p className="mt-4 text-cap text-sil" role="status">
            Netlify stopped answering after {plural(load.sitesRead, 'site')}, so this film covers only those. Reload the page to read the rest.
          </p>
        )}
        <p className="mt-4 text-cap text-cinis">
          Read from Netlify just now: {plural(load.sitesActive, 'site')} active this year of {plural(load.sitesTotal, 'site')}
          {capped ? `; the ${load.sitesPlanned} most recently active are in this film` : ''}
          {unfinished > 0 ? `; ${unfinished} of them had no finished build` : ''}
          {load.sitesSkipped > 0 ? `; ${load.sitesSkipped} hidden from your token` : ''}
          {load.sitesFailed > 0 ? `; ${load.sitesFailed} Netlify didn’t return, so they’re left out` : ''}.{' '}
          <button type="button" className="link" onClick={onSignOut}>
            Sign out
          </button>
        </p>
      </section>
      <TimeLapse year={YEAR} siteName={main.site.name} coats={coats} ticks={ticks} sourceCount={sourceCount} previewsIncluded={previewsIncluded} offsetMinutes={OFFSET} sitePicker={picker} />
      <Redesigns siteName={main.site.name} coats={coats} state={redesigns} offsetMinutes={OFFSET} onLines={onLines} />
      <Shipped deploys={allDeploys} summary={summary} />
      <HardOnes deploys={allDeploys} summary={summary} sites={sites} offsetMinutes={OFFSET} />
      <Team deploys={allDeploys} members={members} accounts={load.accounts} />
      <Cohort
        accountIds={load.accounts.map((a) => a.id)}
        entry={{
          year: YEAR,
          total: summary.total,
          production: summary.production,
          failed: summary.failed,
          activeDays: summary.activeDays,
          longestDayStreak: summary.longestDayStreak,
          nightDeploys: summary.nightDeploys,
          sites: siteYears.length,
          redesigns: redesigns.status === 'done' ? redesigns.redesigns.length : 0,
        }}
        waiting={cohortWaiting}
      />
      <RecordChapter payload={share} waiting={redesignsSettled ? null : 'Waiting for redesign detection to finish, so the record includes them…'} />
    </main>
  )
}

function Body({ state, onSignOut }: { state: YearState; onSignOut: () => void }) {
  if (state.status === 'signed_out') return <SignedOut reason={state.reason} />
  if (state.status === 'error')
    return (
      <main className="mx-auto max-w-[1280px] px-4 pt-16 sm:px-8">
        <p className="entry" role="alert">
          {state.message}
        </p>
      </main>
    )
  if (state.status === 'loading') return <Opening load={state.load} latest={state.load?.reading ?? state.load?.siteYears[0]} />
  return <Film load={state.load} members={state.members} complete={state.complete} onSignOut={onSignOut} />
}

export default function Year() {
  const { state, signOut } = useYear(YEAR)
  return (
    <div className="min-h-dvh">
      <Masthead />
      <Body state={state} onSignOut={signOut} />
    </div>
  )
}
