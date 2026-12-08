import { isFailure, isFinished } from './failures'
import { NetlifyApiError, listAccounts, listDeploysSince, listSites, type NetlifyClientOptions } from './netlifyApi'
import type { Account, Deploy, Site } from './types'

export const DEFAULT_MAX_SITES = 24
const DEFAULT_CONCURRENCY = 2

export interface SiteYear {
  site: Site
  /** In-year deploys, newest first as the API returns them. */
  deploys: Deploy[]
}

export interface LoadState {
  phase: 'accounts' | 'sites' | 'deploys' | 'done'
  accounts: Account[]
  /** Every site the token can see. */
  sitesTotal: number
  /** Sites touched this year (only these can hold this year's deploys). */
  sitesActive: number
  /** How many of the active sites we read (capped for very large accounts). */
  sitesPlanned: number
  sitesRead: number
  /** Sites Netlify wouldn't show us (403) or that vanished while loading (404). */
  sitesSkipped: number
  /** Sites Netlify failed to return (rate limit, server error) after its own retries. */
  sitesFailed: number
  /** Fully read sites with deploys this year, busiest first. */
  siteYears: SiteYear[]
  /** The site being read right now, with the pages read so far (newest first), for the loading scene. */
  reading: SiteYear | null
}

/** A fully read site with at least this many screenshots is enough to start the film. */
export const FILM_START_SCREENSHOTS = 8

function screenshots(deploys: readonly Deploy[]): number {
  return deploys.filter((d) => d.screenshot_url && d.state === 'ready' && !isFailure(d)).length
}

/** The film can start before the whole account is read, once one site can carry the time-lapse. */
export function filmCanStart(state: LoadState): boolean {
  return state.phase === 'done' || state.siteYears.some((s) => screenshots(s.deploys) >= FILM_START_SCREENSHOTS)
}

export interface LoadOptions extends NetlifyClientOptions {
  maxSites?: number
  concurrency?: number
  onProgress?: (state: LoadState) => void
  signal?: AbortSignal
}

/** Sites updated since 1 January, most recently updated first. A site untouched all year has no deploys in it. */
export function activeSites(sites: readonly Site[], year: number): Site[] {
  const start = Date.UTC(year, 0, 1)
  return sites
    .filter((s) => Date.parse(s.updated_at) >= start)
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at) || a.name.localeCompare(b.name))
}

/** Most deploys first; ties go to the most recently updated site. */
export function rankSiteYears(list: readonly SiteYear[]): SiteYear[] {
  return [...list]
    .filter((s) => s.deploys.length > 0)
    .sort((a, b) => b.deploys.length - a.deploys.length || Date.parse(b.site.updated_at) - Date.parse(a.site.updated_at))
}

/**
 * Reads a visitor's year progressively: accounts, then sites, then each active site's deploys
 * (two at a time, paced by netlifyGet). Reports after every site so the film can start early.
 * A 401 stops everything (the sign-in is gone). Any other failure on one site skips only that site:
 * 403/404 count as hidden, the rest as unreadable, and the year keeps what was read.
 */
export async function loadYear(token: string, year: number, opts: LoadOptions = {}): Promise<LoadState> {
  const maxSites = opts.maxSites ?? DEFAULT_MAX_SITES
  const concurrency = opts.concurrency ?? DEFAULT_CONCURRENCY
  let state: LoadState = { phase: 'accounts', accounts: [], sitesTotal: 0, sitesActive: 0, sitesPlanned: 0, sitesRead: 0, sitesSkipped: 0, sitesFailed: 0, siteYears: [], reading: null }
  const emit = (patch: Partial<LoadState>): void => {
    state = { ...state, ...patch }
    opts.onProgress?.(state)
  }

  emit({ accounts: await listAccounts(token, opts) })
  emit({ phase: 'sites' })
  const sites = await listSites(token, opts)
  const active = activeSites(sites, year)
  const planned = active.slice(0, maxSites)
  emit({ phase: 'deploys', sitesTotal: sites.length, sitesActive: active.length, sitesPlanned: planned.length })

  const since = new Date(Date.UTC(year, 0, 1)).toISOString()
  const until = Date.UTC(year + 1, 0, 1)
  const queue = [...planned]
  let stopped = false
  const worker = async (): Promise<void> => {
    for (let site = queue.shift(); site; site = queue.shift()) {
      if (opts.signal?.aborted || stopped) return
      try {
        const keep = (ds: readonly Deploy[]): Deploy[] => ds.filter((d) => Date.parse(d.created_at) < until && isFinished(d))
        const deploys = keep(await listDeploysSince(site.id, since, token, opts, (soFar) => emit({ reading: { site, deploys: keep(soFar) } })))
        emit({ sitesRead: state.sitesRead + 1, siteYears: rankSiteYears([...state.siteYears, { site, deploys }]), reading: null })
      } catch (error: unknown) {
        if (error instanceof NetlifyApiError && (error.status === 403 || error.status === 404)) {
          emit({ sitesRead: state.sitesRead + 1, sitesSkipped: state.sitesSkipped + 1 })
          continue
        }
        if (error instanceof NetlifyApiError && error.code !== 'unauthorized') {
          emit({ sitesRead: state.sitesRead + 1, sitesFailed: state.sitesFailed + 1 })
          continue
        }
        stopped = true
        throw error
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, planned.length) }, worker))
  emit({ phase: 'done', reading: null })
  return state
}
