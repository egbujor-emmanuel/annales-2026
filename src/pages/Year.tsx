import { useCallback, useMemo, useState } from 'react'
import { Board } from '../components/Board'
import { Masthead } from '../components/Masthead'
import { YearCarousel, type YearSlide } from '../components/YearCarousel'
import { Calendar } from '../components/film/Calendar'
import { Cohort } from '../components/film/Cohort'
import { HardOnes } from '../components/film/HardOnes'
import { RecordChapter } from '../components/film/Record'
import { Redesigns } from '../components/film/Redesigns'
import { Shipped } from '../components/film/Shipped'
import { Team } from '../components/film/Team'
import { Tunnel } from '../components/film/Tunnel'
import { useRedesigns } from '../hooks/useRedesigns'
import { useYear, type YearState } from '../hooks/useYear'
import { cleanTitle, dayMonth, monthName, plural } from '../lib/chronicle'
import { screenshotUrl, type SharePayload } from '../lib/contract'
import type { LoadState, SiteYear } from '../lib/loader'
import { commitHeadline } from '../lib/reel'
import { bookendSite, busiestDay, calendarView, calendarYear, firstDeploy, longestRun, recoveryAfter } from '../lib/story'
import { coatsFrom, sample, type Coat } from '../lib/timeline'
import type { Member } from '../lib/types'
import { summarizeYear } from '../lib/year'
import { useReducedMotion, useSmoothScroll } from '../motion'
import { SignInButton } from './Home'

const YEAR = new Date().getFullYear()
const OFFSET = -new Date().getTimezoneOffset()
const MAX_COATS = 160
const MIN_PRODUCTION_COATS = 4
const SHARE_FRAMES = 24
const TUNNEL_FRAMES = 14
const REEL_FRAMES = 40
const STAGE_HEIGHT = 'clamp(420px, 62svh, 620px)'

const isoDay = (iso: string): string => {
  const [, m, d] = iso.split('-').map(Number)
  return `${d} ${monthName(m - 1)}`
}
/** Site names are hyphenated slugs; a heading must not break one across lines. */
const SiteName = ({ name }: { name: string }) => <span className="whitespace-nowrap">{name}</span>
const quoted = (title: string | null): string | null => {
  const t = cleanTitle(commitHeadline(title))
  return t ? `“${t}”` : null
}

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

function reelSlide(c: Coat, siteName: string, redesign: boolean): YearSlide {
  const when = dayMonth(c.createdAt, OFFSET)
  const title = cleanTitle(commitHeadline(c.title)) ?? 'Untitled deploy'
  const kind = c.context === 'production' ? 'production deploy' : 'preview deploy'
  return {
    id: c.id,
    image: c.screenshot,
    alt: `${siteName} on ${when}, after the ${kind} “${title}”.`,
    kicker: `${when}, ${kind}`,
    title,
    caption: redesign ? 'This is where it changed: the biggest visual jump around here, found by comparing the screenshots.' : undefined,
    href: c.permalink ?? undefined,
  }
}

function Film({ load, members, complete, onSignOut }: { load: LoadState; members: Member[]; complete: boolean; onSignOut: () => void }) {
  const reduced = useReducedMotion()
  useSmoothScroll(!reduced)
  // The reel is pinned to a site by id, so sites streaming in later never yank it away mid-film.
  // It opens on the busiest site read so far that actually has screenshots.
  const [siteId, setSiteId] = useState(() => (load.siteYears.find((s) => coatsFrom(s.deploys, { productionOnly: false }).length > 0) ?? load.siteYears[0])?.site.id ?? null)
  const [lines, setLines] = useState<Record<string, string | null>>({})
  const onLines = useCallback((l: Record<string, string | null>) => setLines(l), [])

  const siteYears = load.siteYears
  const main = siteYears.find((s) => s.site.id === siteId) ?? siteYears[0]
  const allDeploys = useMemo(() => siteYears.flatMap((s) => s.deploys), [siteYears])
  const summary = useMemo(() => summarizeYear(allDeploys, YEAR, OFFSET), [allDeploys])
  const sites = useMemo(() => new Map(siteYears.map((s) => [s.site.id, s.site])), [siteYears])
  const siteName = (id: string): string => sites.get(id)?.name ?? 'one of your sites'

  // Every photographed version across the account: the tunnel and the two bookends come from these.
  const allCoats = useMemo(() => coatsFrom(allDeploys, { productionOnly: false }), [allDeploys])
  const tunnelFrames = useMemo(() => sample(allCoats, TUNNEL_FRAMES).map((c) => ({ id: c.id, src: c.screenshot })), [allCoats])
  const first = allCoats[0]
  // The story starts at the year's first deploy, even when Netlify didn't photograph that one.
  const opener = useMemo(() => firstDeploy(allDeploys, YEAR), [allDeploys])

  const days = useMemo(() => calendarYear(allDeploys, YEAR, OFFSET), [allDeploys])
  const closeUp = useMemo(() => calendarView(days).closeUp, [days])
  const run = useMemo(() => longestRun(allDeploys, YEAR, OFFSET), [allDeploys])
  const busiest = useMemo(() => busiestDay(allDeploys, YEAR, OFFSET), [allDeploys])
  const recovery = useMemo(() => recoveryAfter(allDeploys, summary.longestFailStreak), [allDeploys, summary])

  const { coats, sourceCount, previewsIncluded } = useMemo(() => {
    const deploys = main?.deploys ?? []
    const prod = coatsFrom(deploys, { productionOnly: true })
    const usePreviews = prod.length < MIN_PRODUCTION_COATS
    const chosen = usePreviews ? coatsFrom(deploys, { productionOnly: false }) : prod
    return { coats: sample(chosen, MAX_COATS), sourceCount: chosen.length, previewsIncluded: usePreviews }
  }, [main])
  const redesigns = useRedesigns(coats)
  const redesignIds = useMemo(() => new Set(redesigns.status === 'done' ? redesigns.redesigns.map((r) => r.afterId) : []), [redesigns])
  const reelSlides = useMemo(() => {
    const keep = new Set(coats.flatMap((c, i) => (redesignIds.has(c.id) ? [i] : [])))
    return sample(coats, REEL_FRAMES, keep).map((c) => reelSlide(c, main?.site.name ?? 'Your site', redesignIds.has(c.id)))
  }, [coats, redesignIds, main])
  const redesignsSettled = redesigns.status === 'done' || redesigns.status === 'unsupported' || redesigns.status === 'failed'
  // Comparing needs a real redesign count; until detection finishes there isn't one to send.
  const cohortWaiting = !complete
    ? 'Waiting for the rest of your sites, so the counts you send are final…'
    : redesigns.status === 'done' ? null : redesigns.status === 'unsupported' || redesigns.status === 'failed' ? 'The screenshot comparison didn’t finish, so there’s no redesign count to send.' : 'Waiting for the redesign count…'
  // The ending compares one site with itself; the reel's site when it has two photographed versions.
  const ending = useMemo(() => {
    const id = bookendSite(allCoats, main?.site.id ?? null)
    const own = id ? allCoats.filter((c) => c.siteId === id) : []
    return own.length > 1 ? { siteId: id as string, first: own[0], last: own[own.length - 1] } : null
  }, [allCoats, main])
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
          becomes a frame in the film.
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

  const reelLine =
    coats.length > 1 ? (
      <>
        Then <SiteName name={main.site.name} /> went through {plural(sourceCount, previewsIncluded ? 'version' : 'production version')}.
      </>
    ) : (
      <>
        <SiteName name={main.site.name} /> has one photographed version this year.
      </>
    )
  const reelSub = previewsIncluded
    ? 'Previews and drafts are included, because it had too few production deploys to fill the reel.'
    : coats.length < sourceCount
      ? `${coats.length} of them, spread evenly across the year, play below.`
      : 'Every one of them plays below, oldest first.'
  const busiestTitles = busiest && busiest.titles.length > 0 ? busiest.titles : []
  const busiestLine = busiest
    ? `Your busiest day was ${isoDay(busiest.date)}: ${plural(busiest.deploys, 'deploy')}${
        busiestTitles.length > 1 ? `, from “${busiestTitles[0]}” to “${busiestTitles[busiestTitles.length - 1]}”` : busiestTitles.length === 1 ? `, “${busiestTitles[0]}”` : ''
      }.`
    : null
  const runLine = run && run.length > 1 ? `Your longest run was ${plural(run.length, 'day')} in a row, ${isoDay(run.startDate)} to ${isoDay(run.endDate)}.` : null

  return (
    <main>
      {tunnelFrames.length > 0 ? (
        <Tunnel frames={tunnelFrames}>
          <h1 id="opening" className="t-year">
            {YEAR}
          </h1>
          <p className="entry">{opening}</p>
        </Tunnel>
      ) : (
        <section className="mx-auto max-w-[1280px] px-4 pt-12 sm:px-8">
          <h1 id="opening" className="t-year">
            {YEAR}
          </h1>
          <p className="entry mt-8 !max-w-[40ch]">{opening}</p>
        </section>
      )}

      <section aria-label="What Annales read" className="mx-auto max-w-[1280px] px-4 pt-10 sm:px-8">
        {!complete && (
          <p className="text-cap text-cinis" role="status">
            Still reading: {load.sitesRead} of {plural(load.sitesPlanned, 'site')} so far. The counts below grow as the rest arrive.
          </p>
        )}
        {complete && load.phase !== 'done' && (
          <p className="text-cap text-sil" role="status">
            Netlify stopped answering after {plural(load.sitesRead, 'site')}, so this film covers only those. Reload the page to read the rest.
          </p>
        )}
        <p className="mt-2 text-cap text-cinis">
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

      {first && opener && (
        <section aria-labelledby="first-frame" className="mx-auto grid max-w-[1280px] grid-cols-1 gap-x-6 gap-y-8 px-4 py-24 sm:px-8 md:grid-cols-12 md:py-32">
          <div className="md:col-span-4">
            <h2 id="first-frame" className="act-line">
              It started on {dayMonth(opener.created_at, OFFSET)}.
            </h2>
            <p className="act-sub">
              {siteName(opener.site_id)}
              {quoted(opener.title) ? `, ${quoted(opener.title)}` : ''}.{' '}
              {dayMonth(opener.created_at, OFFSET) === dayMonth(first.createdAt, OFFSET)
                ? 'The first version Netlify photographed this year.'
                : `Netlify’s first photograph of the year came on ${dayMonth(first.createdAt, OFFSET)}, from ${siteName(first.siteId)}.`}
            </p>
          </div>
          <figure className="md:col-span-8">
            <div className="frame">
              <img src={first.screenshot} alt={`${siteName(first.siteId)} on ${dayMonth(first.createdAt, OFFSET)}, the first version Netlify photographed this year.`} crossOrigin="anonymous" loading="lazy" />
            </div>
            {first.permalink && (
              <figcaption className="mt-3 text-cap">
                <a className="link" href={first.permalink} target="_blank" rel="noopener noreferrer">
                  Open this version
                </a>
                <span className="text-cinis"> (Netlify still serves every deploy at its own address)</span>
              </figcaption>
            )}
          </figure>
        </section>
      )}

      {reelSlides.length > 0 && (
        <section id="reel" aria-labelledby="reel-h" className="pb-8">
          <div className="mx-auto max-w-[1280px] px-4 sm:px-8">
            <h2 id="reel-h" className="act-line">
              {reelLine}
            </h2>
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
              <p className="act-sub !mt-0">{reelSub}</p>
              {picker}
            </div>
          </div>
          <div className="mt-8">
            <YearCarousel
              key={main.site.id}
              slides={reelSlides}
              name={`${main.site.name} in ${YEAR}, version by version, oldest first`}
              label={`${main.site.name}, version by version`}
              style={{ height: STAGE_HEIGHT }}
            />
          </div>
        </section>
      )}

      {/* A close-up month is narrow, so its words sit beside it; the full year needs the whole width. */}
      <section
        id="days"
        aria-labelledby="days-h"
        className={`mx-auto max-w-[1280px] px-4 py-24 sm:px-8 md:py-32${closeUp ? ' grid grid-cols-1 gap-x-6 lg:grid-cols-12' : ''}`}
      >
        <div className={closeUp ? 'lg:col-span-5' : undefined}>
          <h2 id="days-h" className="act-line">
            You shipped on {plural(summary.activeDays, 'day')}.
          </h2>
          <div className="act-sub space-y-2">
            {runLine && <p>{runLine}</p>}
            {busiestLine && <p>{busiestLine}</p>}
            {summary.nightDeploys > 0 && <p>{plural(summary.nightDeploys, 'deploy')} went out between midnight and 5 a.m. your time.</p>}
          </div>
        </div>
        <div className={closeUp ? 'mt-12 lg:col-span-7 lg:mt-2' : 'mt-12'}>
          <Calendar days={days} run={run} busiestMonth={summary.busiestMonth?.month ?? null} />
        </div>
      </section>

      <Redesigns siteName={main.site.name} coats={coats} state={redesigns} offsetMinutes={OFFSET} onLines={onLines} />
      <Shipped deploys={allDeploys} summary={summary} />
      <HardOnes deploys={allDeploys} summary={summary} sites={sites} offsetMinutes={OFFSET} recovery={recovery} />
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

      {ending && (
        <section id="ending" aria-labelledby="ending-h" className="mx-auto max-w-[1280px] px-4 py-24 sm:px-8 md:py-32">
          <h2 id="ending-h" className="act-line">
            And here’s where <SiteName name={siteName(ending.siteId)} /> ended up, on {dayMonth(ending.last.createdAt, OFFSET)}.
          </h2>
          <p className="act-sub">Its first and its latest version Netlify photographed this year, side by side.</p>
          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
            {[ending.first, ending.last].map((c, i) => (
              <figure key={c.id}>
                <div className="frame">
                  <img src={c.screenshot} alt={`${siteName(c.siteId)} on ${dayMonth(c.createdAt, OFFSET)}.`} crossOrigin="anonymous" loading="lazy" />
                </div>
                <figcaption className="mt-3">
                  <span className="font-semibold">{i === 0 ? 'First' : 'Latest'}</span>
                  <span className="text-cinis">
                    , {dayMonth(c.createdAt, OFFSET)}
                    {quoted(c.title) ? `: ${quoted(c.title)}` : ''}
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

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
    <div className="film">
      <Masthead tone="dark" />
      <Body state={state} onSignOut={signOut} />
    </div>
  )
}
