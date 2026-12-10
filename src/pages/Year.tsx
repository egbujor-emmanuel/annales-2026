import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Board } from '../components/Board'
import { EndingLine } from '../components/film/EndingLine'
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
import { changeVerdict, useRedesigns } from '../hooks/useRedesigns'
import { useYear, type YearState } from '../hooks/useYear'
import { cleanTitle, dayMonth, monthName, plural } from '../lib/chronicle'
import { screenshotUrl, type SharePayload } from '../lib/contract'
import type { LoadState, SiteYear } from '../lib/loader'
import { commitHeadline } from '../lib/reel'
import { bookendSite, busiestDay, calendarView, calendarYear, firstDeploy, longestRun, recoveryAfter } from '../lib/story'
import { coatsFrom, sample, type Coat } from '../lib/timeline'
import type { Member } from '../lib/types'
import { summarizeYear } from '../lib/year'
import { ScrollTrigger, useReducedMotion, useSmoothScroll } from '../motion'
import { Link } from '../router'
import { recordWindow } from '../lib/window'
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
      <h1 className="t-year">{YEAR}</h1>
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
        <h1 className="t-year">{YEAR}</h1>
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

interface FilmProps {
  load: LoadState
  members: Member[]
  membersFailed: boolean
  complete: boolean
  onSignOut: () => void
}

function Film({ load, members, membersFailed, complete, onSignOut }: FilmProps) {
  const reduced = useReducedMotion()
  useSmoothScroll(!reduced)
  // The reel follows the busiest site that Netlify photographed. Sites stream in, so it may move to a busier one
  // while the account is still being read; once every site is in, it is pinned and never changes again.
  const photographed = load.siteYears.find((s) => coatsFrom(s.deploys, { productionOnly: false }).length > 0) ?? load.siteYears[0]
  const candidateId = photographed?.site.id ?? null
  const [siteId, setSiteId] = useState(candidateId)
  const pinned = useRef(false)
  useEffect(() => {
    if (pinned.current) return
    if (candidateId !== siteId) setSiteId(candidateId)
    if (complete) pinned.current = true
  }, [candidateId, siteId, complete])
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
  const tunnelFrames = useMemo(
    () =>
      sample(allCoats, TUNNEL_FRAMES).map((c) => ({
        id: c.id,
        src: c.screenshot,
      })),
    [allCoats],
  )
  // The story starts at the year's first deploy, even when Netlify didn't photograph that one. Its picture is the
  // first photograph of that same site when there is one, so the words and the image are about one thing.
  const opener = useMemo(() => firstDeploy(allDeploys, YEAR), [allDeploys])
  const first = (opener && allCoats.find((c) => c.siteId === opener.site_id)) || allCoats[0]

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
    return {
      coats: sample(chosen, MAX_COATS),
      sourceCount: chosen.length,
      previewsIncluded: usePreviews,
    }
  }, [main])
  const redesigns = useRedesigns(coats)
  // Keyed on the ids themselves: detection reports progress many times, and each report must not rebuild the reel.
  const redesignKey = redesigns.status === 'done' ? redesigns.redesigns.map((r) => r.afterId).join(',') : ''
  const redesignIds = useMemo(() => new Set(redesignKey ? redesignKey.split(',') : []), [redesignKey])
  const reelSlides = useMemo(() => {
    const keep = new Set(coats.flatMap((c, i) => (redesignIds.has(c.id) ? [i] : [])))
    return sample(coats, REEL_FRAMES, keep).map((c) => reelSlide(c, main?.site.name ?? 'Your site', redesignIds.has(c.id)))
  }, [coats, redesignIds, main])
  const redesignsSettled = redesigns.status === 'done' || redesigns.status === 'unsupported' || redesigns.status === 'failed'
  // Comparing sends counts as final, so it waits for complete counts and says why when they can't be.
  const partialRead = load.phase !== 'done' || load.sitesFailed > 0 || load.sitesSkipped > 0 || load.sitesActive > load.sitesPlanned
  const cohortWaiting = !complete
    ? 'Waiting for the rest of your sites, so the counts you send are final…'
    : partialRead
      ? 'Not every site was read this time, so your counts would be incomplete and comparing is off. Reload the page to read them again.'
      : redesigns.status === 'unsupported' || redesigns.status === 'failed'
        ? 'The screenshot comparison didn’t finish, so there’s no redesign count to send.'
        : redesigns.status !== 'done'
          ? 'Waiting for the redesign count…'
          : coats.length >= 2 && redesigns.compared < 2
            ? 'Too few screenshots could be read to count redesigns, so there’s no redesign count to send.'
            : null

  // The ending compares one site with itself; the reel's site when it has two photographed versions.
  const ending = useMemo(() => {
    const id = bookendSite(allCoats, main?.site.id ?? null)
    const own = id ? allCoats.filter((c) => c.siteId === id) : []
    return own.length > 1 ? { siteId: id as string, first: own[0], last: own[own.length - 1] } : null
  }, [allCoats, main])
  // The pixels decide whether the ending's two versions differ; the redesign act and the ending both read this one
  // verdict, so they can't disagree, and the model is only asked to describe a change the pixels confirmed.
  const endingPair = useMemo(() => (ending ? [ending.first, ending.last] : []), [ending])
  const endsChanged = changeVerdict(useRedesigns(endingPair, 1))
  // When the ending's pair is exactly a redesign already shown, the ending points back to it instead of repeating it.
  const endingRedesign =
    ending && main && ending.siteId === main.site.id && redesigns.status === 'done'
      ? redesigns.redesigns.find((r) => r.beforeId === ending.first.id && r.afterId === ending.last.id)
      : undefined
  const endingSameAs = endingRedesign && ending ? dayMonth(ending.last.createdAt, OFFSET) : null
  // Sentences the redesign act already showed, so the ending can say so when the AI describes the year the same way.
  const shownLines = useMemo(() => {
    if (!ending || !main || ending.siteId !== main.site.id) return []
    return Object.entries(lines).flatMap(([id, line]) => {
      const coat = allCoats.find((c) => c.id === id)
      return line && coat ? [{ line, date: dayMonth(coat.createdAt, OFFSET) }] : []
    })
  }, [ending, main, lines, allCoats])
  // Sites, the reel and the calendar's close-up arrive while the film plays and change the page's height, so every
  // scroll trigger below them is re-measured once things settle.
  useEffect(() => {
    const id = window.setTimeout(() => ScrollTrigger.refresh(), 250)
    return () => window.clearTimeout(id)
  }, [siteYears, closeUp, reelSlides.length, redesigns.status])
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
                ? [
                    {
                      before: before.screenshot,
                      after: after.screenshot,
                      dateIso: after.createdAt,
                      line: lines[after.id] ?? null,
                    },
                  ]
                : []
            })
          : [],
    }
  }, [main, coats, siteSummary, redesigns, lines])

  // A record stores the AI sentence for each redesign, so it waits until every one has an answer (or a refusal).
  const coatIds = new Set(coats.map((c) => c.id))
  const linesPending =
    redesigns.status === 'done' && redesigns.redesigns.some((r) => coatIds.has(r.beforeId) && coatIds.has(r.afterId) && !(r.afterId in lines))
  const recordWaiting = !redesignsSettled
    ? 'Waiting for redesign detection to finish, so the record includes them…'
    : linesPending
      ? 'Waiting for the AI to describe each redesign, so the record includes its sentences…'
      : null

  if (siteYears.length === 0) {
    const unread = load.sitesFailed + load.sitesSkipped
    if (unread > 0 || load.phase !== 'done') {
      return (
        <main className="mx-auto max-w-[1280px] px-4 pb-24 pt-16 sm:px-8">
          <h1 className="t-year">{YEAR}</h1>
          <p className="entry mt-8" role="alert">
            Annales couldn’t read your sites this time, so there’s nothing to play yet.
          </p>
          <p className="measure mt-4 text-cinis">
            {load.sitesFailed > 0 ? `Netlify didn’t return ${plural(load.sitesFailed, 'site')}. ` : ''}
            {load.sitesSkipped > 0 ? `${plural(load.sitesSkipped, 'site')} ${load.sitesSkipped === 1 ? 'is' : 'are'} hidden from your sign-in. ` : ''}
            {load.phase !== 'done' ? 'The read stopped before it finished. ' : ''}
            Reload the page to try again.
          </p>
        </main>
      )
    }
    return (
      <main className="mx-auto max-w-[1280px] px-4 pb-24 pt-16 sm:px-8">
        <h1 className="t-year">{YEAR}</h1>
        <p className="entry mt-8">
          {load.sitesTotal === 0 ? 'There are no sites on this Netlify account yet.' : `Your sites have no ${YEAR} deploys on record.`}
        </p>
        <p className="measure mt-4 text-cinis">
          {load.sitesTotal === 0
            ? 'Ship a site and come back: every deploy becomes a frame in the film.'
            : `Annales looked at ${plural(load.sitesTotal, 'site')} and found no deploy from this year that Netlify still keeps (it deletes old deploys after each site’s retention period). Ship something and come back: every deploy becomes a frame in the film.`}
        </p>
        <p className="measure mt-4 text-cinis">
          Meanwhile, the{' '}
          <Link href="/" className="link">
            start page
          </Link>{' '}
          plays real {YEAR} deploys of 12 public open-source sites, and{' '}
          <Link href="/r/UdiTWXujBJ" className="link">
            a published record
          </Link>{' '}
          shows what a kept year looks like.{' '}
          <button type="button" className="link" onClick={onSignOut}>
            Sign out
          </button>
        </p>
      </main>
    )
  }

  const picker =
    siteYears.length > 1 ? (
      <label className="flex items-center gap-3 text-cap">
        <span className="text-cinis">Site</span>
        <select
          className="min-h-[44px] rounded-[3px] bg-calx-old px-3 text-body"
          value={main.site.id}
          onChange={(e) => {
            pinned.current = true // a site the visitor picked is never replaced by a busier one arriving later
            setSiteId(e.target.value)
          }}
        >
          {siteYears.map((s) => (
            <option key={s.site.id} value={s.site.id}>
              {s.site.name} ({s.deploys.length})
            </option>
          ))}
        </select>
      </label>
    ) : null

  const capped = load.sitesActive > load.sitesPlanned
  // Netlify deletes deploys after each site's retention period, so the film says where its record starts.
  const record = recordWindow(
    siteYears.map((y) => y.site),
    YEAR,
    Date.now(),
  )
  const recordFromText = dayMonth(`${record.from}T12:00:00Z`, 0)
  // Netlify deletes failed builds sooner than others: after 30 days on Free and Starter teams, 90 on paid ones. The
  // note only matters when the span shown is longer than that, and nothing can be missing from before a site existed.
  const cleanupWindow = load.accounts.some((a) => /free|starter/i.test(a.type_name ?? '')) ? 30 : 90
  const oldestSite = Math.min(...[...sites.values()].map((s) => Date.parse(s.created_at ?? '')).filter(Number.isFinite))
  const shownFrom = Math.max(Date.parse(`${record.wholeYear ? `${YEAR}-01-01` : record.from}T00:00:00Z`), oldestSite)
  const failureCleanup = Date.now() - shownFrom > cleanupWindow * 86_400_000 ? cleanupWindow : null
  const keptDays = record.wholeYear
    ? null
    : new Set(allDeploys.map((d) => new Date(Date.parse(d.created_at) + OFFSET * 60_000).toISOString().slice(0, 10)).filter((k) => k >= record.from)).size
  const endingCreated = ending ? (sites.get(ending.siteId)?.created_at ?? '') : ''
  const endingWhole = record.wholeYear || endingCreated >= record.from
  const recordNote = record.wholeYear
    ? null
    : `Netlify reports a ${record.days}-day retention for these sites, so this record runs from ${recordFromText}; older deploys aren’t kept, apart from each site’s published deploy and its latest successful deploy on each branch.`
  // Sites touched this year whose only deploys were cancelled, skipped or still building.
  const unfinished = Math.max(0, load.sitesRead - load.sitesSkipped - load.sitesFailed - siteYears.length)
  const productionDates = allDeploys.filter((d) => d.context === 'production' && d.state === 'ready').map((d) => d.created_at)
  const topCount = siteYears[0]?.deploys.length ?? 0
  const leaders = siteYears.filter((s) => s.deploys.length === topCount).map((s) => s.site.name)
  const leaderText = leaders.length > 2 ? `${leaders.length} sites tied for the most` : `${leaders.join(' and ')} got the most`
  const deployed = record.wholeYear
    ? `You deployed ${plural(summary.total, 'time')}`
    : `Netlify still keeps ${plural(summary.total, 'deploy')} of yours this year`
  const opening =
    siteYears.length > 1
      ? `${deployed} across ${plural(siteYears.length, 'site')}. ${leaderText}.`
      : load.sitesActive === 1
        ? `${deployed}${record.wholeYear ? ' this year' : ''}, all to ${siteYears[0].site.name}.`
        : `${deployed}${record.wholeYear ? ' this year' : ''}. ${siteYears[0].site.name} is the only site with finished builds Annales could read.`

  // When the busiest site has no photographs the reel follows another one, and says so instead of switching silently.
  const busiestSite = siteYears[0]
  const unphotographed = siteYears.filter((s) => s.deploys.length === topCount && s.site.id !== main?.site.id).map((s) => s.site.name)
  const unphotographedText =
    unphotographed.length > 2
      ? `Your ${unphotographed.length} busiest sites have`
      : `${(unphotographed.length > 0 ? unphotographed : [busiestSite?.site.name ?? '']).join(' and ')} ${unphotographed.length > 1 ? 'have' : 'has'}`
  const reelSwitched = Boolean(
    busiestSite && main && busiestSite.site.id !== main.site.id && busiestSite.site.id !== photographed?.site.id && photographed?.site.id === main.site.id,
  )
  const reelLine =
    coats.length > 1 ? (
      reelSwitched ? (
        <>
          {unphotographedText} no screenshots this year, so the reel follows <SiteName name={main.site.name} />, through{' '}
          {plural(sourceCount, previewsIncluded ? 'version' : 'production version')}.
        </>
      ) : (
        <>
          Then <SiteName name={main.site.name} />
          {siteYears.length > 1 && main.site.id === busiestSite?.site.id ? ', your busiest,' : ''} went through{' '}
          {plural(sourceCount, previewsIncluded ? 'version' : 'production version')}.
        </>
      )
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
        busiestTitles.length > 1
          ? `, from “${busiestTitles[0]}” to “${busiestTitles[busiestTitles.length - 1]}”`
          : busiestTitles.length === 1
            ? `, “${busiestTitles[0]}”`
            : ''
      }.`
    : null
  const runReachesBack = run !== null && !record.wholeYear && run.startDate < record.from
  const runLine =
    run && run.length > 1
      ? runReachesBack
        ? `Your longest run in what Netlify keeps was at least ${plural(run.length, 'day')} in a row, ${isoDay(run.startDate)} to ${isoDay(run.endDate)}.`
        : `Your longest run was ${plural(run.length, 'day')} in a row, ${isoDay(run.startDate)} to ${isoDay(run.endDate)}.`
      : null

  // What was read from Netlify: inside the tunnel's first screen when there is one, so the opening shot carries it.
  const readStatus = (
    <section aria-label="What Annales read">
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
  )

  return (
    <main>
      {tunnelFrames.length > 0 ? (
        <Tunnel frames={tunnelFrames} footer={readStatus}>
          <h1 id="opening" className="t-year">
            {YEAR}
          </h1>
          <p className="entry">{opening}</p>
          {recordNote && <p className="act-sub !max-w-[52ch]">{recordNote}</p>}
        </Tunnel>
      ) : (
        <section className="mx-auto max-w-[1280px] px-4 pt-12 sm:px-8">
          <h1 id="opening" className="t-year">
            {YEAR}
          </h1>
          <p className="entry mt-8 !max-w-[40ch]">{opening}</p>
          {recordNote && <p className="act-sub !max-w-[52ch]">{recordNote}</p>}
        </section>
      )}
      {tunnelFrames.length === 0 && <div className="mx-auto max-w-[1280px] px-4 pt-10 sm:px-8">{readStatus}</div>}

      {first && opener && (
        <section aria-labelledby="first-frame" className="mx-auto grid max-w-[1280px] grid-cols-1 gap-x-6 gap-y-8 px-4 py-24 sm:px-8 md:grid-cols-12 md:py-32">
          <div className="md:col-span-4">
            <h2 id="first-frame" className="act-line">
              {record.wholeYear ? 'It started on' : 'The oldest deploy Netlify still keeps is from'} {dayMonth(opener.created_at, OFFSET)}.
            </h2>
            <p className="act-sub">
              {siteName(opener.site_id)}
              {quoted(opener.title) ? `, ${quoted(opener.title)}` : ''}.{' '}
              {dayMonth(opener.created_at, OFFSET) === dayMonth(first.createdAt, OFFSET) && first.siteId === opener.site_id
                ? record.wholeYear
                  ? 'The first version Netlify photographed this year.'
                  : 'The oldest version Netlify still has a photograph of.'
                : first.siteId === opener.site_id
                  ? `${record.wholeYear ? 'Netlify first photographed it on' : 'The oldest photograph Netlify keeps of it is from'} ${dayMonth(first.createdAt, OFFSET)}; that’s the picture here.`
                  : `That deploy has no photograph. ${record.wholeYear ? 'Netlify’s first photograph of the year came on' : 'The oldest photograph Netlify keeps is from'} ${dayMonth(first.createdAt, OFFSET)}, from ${siteName(first.siteId)}.`}
            </p>
          </div>
          <figure className="md:col-span-8">
            <div className="frame">
              <img
                src={first.screenshot}
                alt={`${siteName(first.siteId)} on ${dayMonth(first.createdAt, OFFSET)}.`}
                width={960}
                height={600}
                crossOrigin="anonymous"
                loading="lazy"
              />
            </div>
            {first.permalink && (
              <figcaption className="mt-3 text-cap">
                <a className="link" href={first.permalink} target="_blank" rel="noopener noreferrer">
                  Open this version
                </a>
                <span className="text-cinis"> (Netlify still serves this deploy at its own address)</span>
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
            You shipped on {plural(summary.activeDays, 'day')}
            {record.wholeYear ? '' : ' that Netlify still has a record of'}
            {keptDays !== null && keptDays !== summary.activeDays ? `, ${keptDays} of them since ${recordFromText}` : ''}.
          </h2>
          <div className="act-sub space-y-2">
            {runLine && <p>{runLine}</p>}
            {busiestLine && <p>{busiestLine}</p>}
            {summary.nightDeploys > 0 && <p>{plural(summary.nightDeploys, 'deploy')} went out between midnight and 5 a.m. your time.</p>}
            {!record.wholeYear && (
              <p>From before {recordFromText} Netlify keeps only each site’s published deploy and its latest on each branch, so those days are incomplete.</p>
            )}
          </div>
        </div>
        <div className={closeUp ? 'mt-12 lg:col-span-7 lg:mt-2' : 'mt-12'}>
          <Calendar days={days} run={run} busiestMonth={summary.busiestMonth?.month ?? null} recordFrom={record.wholeYear ? null : record.from} />
        </div>
      </section>

      <Redesigns
        siteName={main.site.name}
        coats={coats}
        state={redesigns}
        offsetMinutes={OFFSET}
        onLines={onLines}
        endsChanged={ending?.siteId === main.site.id ? endsChanged : null}
      />
      <Shipped deploys={allDeploys} summary={summary} complete={complete} />
      <HardOnes
        deploys={allDeploys}
        summary={summary}
        sites={sites}
        offsetMinutes={OFFSET}
        recovery={recovery}
        since={record.wholeYear ? null : recordFromText}
        recordFrom={record.wholeYear ? null : record.from}
        cleanupDays={failureCleanup}
      />
      <Team deploys={allDeploys} members={members} membersFailed={membersFailed} accounts={load.accounts} />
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
        productionDates={productionDates}
        recordFrom={record.from}
      />

      {ending && (
        <section id="ending" aria-labelledby="ending-h" className="mx-auto max-w-[1280px] px-4 py-24 sm:px-8 md:py-32">
          <h2 id="ending-h" className="act-line">
            And here’s where <SiteName name={siteName(ending.siteId)} /> ended up, on {dayMonth(ending.last.createdAt, OFFSET)}.
          </h2>
          <p className="act-sub">
            {endingWhole
              ? 'Its first and its latest version Netlify photographed this year, side by side.'
              : 'The oldest and the latest version Netlify still keeps, side by side.'}
          </p>
          <EndingLine before={ending.first.screenshot} after={ending.last.screenshot} changed={endsChanged} sameAs={endingSameAs} shownLines={shownLines} />
          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
            {[ending.first, ending.last].map((c, i) => (
              <figure key={c.id}>
                <div className="frame">
                  <img
                    src={c.screenshot}
                    alt={`${siteName(c.siteId)} on ${dayMonth(c.createdAt, OFFSET)}.`}
                    width={960}
                    height={600}
                    crossOrigin="anonymous"
                    loading="lazy"
                  />
                </div>
                <figcaption className="mt-3">
                  <span className="font-semibold">{i === 0 ? (endingWhole ? 'First' : 'Oldest kept') : 'Latest'}</span>
                  <span className="text-cinis">
                    , {dayMonth(c.createdAt, OFFSET)}
                    {CONTEXT_NOTE[c.context] ?? ''}
                    {quoted(c.title) ? `: ${quoted(c.title)}` : ''}
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      <RecordChapter payload={share} waiting={recordWaiting} />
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
  return <Film load={state.load} members={state.members} membersFailed={state.membersFailed} complete={state.complete} onSignOut={onSignOut} />
}

/** Shown after an ending frame's date when it isn't a production deploy, since the reel plays production only. */
const CONTEXT_NOTE: Readonly<Record<string, string>> = { 'deploy-preview': ' (deploy preview)', 'branch-deploy': ' (branch deploy)' }

export default function Year() {
  const { state, signOut } = useYear(YEAR)
  return (
    <div className="film">
      <Masthead tone="dark" />
      <Body state={state} onSignOut={signOut} />
    </div>
  )
}
