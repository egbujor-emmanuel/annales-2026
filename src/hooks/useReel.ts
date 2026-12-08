import { useEffect, useState } from 'react'
import { loadToken, signOut } from '../lib/auth'
import { activeSites } from '../lib/loader'
import { NetlifyApiError, listDeploysSince, listSites } from '../lib/netlifyApi'
import { ownFramesFrom, type OwnFrame, type PublicYear } from '../lib/reel'
import type { Deploy, Site } from '../lib/types'

const MAX_FRAMES = 12
/** Most recently updated sites read for the home reel. The full film on /year reads them all. */
const OWN_SITES = 6

export type PublicLoad = { status: 'loading' } | { status: 'ready'; data: PublicYear } | { status: 'failed' }

export type OwnLoad =
  | { status: 'signed_out' }
  | { status: 'reading'; frames: OwnFrame[] }
  | { status: 'ready'; frames: OwnFrame[] }
  | { status: 'empty' }
  | { status: 'failed' }

const isAbort = (e: unknown): boolean => e instanceof DOMException && e.name === 'AbortError'

function usePublicYear(): PublicLoad {
  const [load, setLoad] = useState<PublicLoad>({ status: 'loading' })
  useEffect(() => {
    let live = true
    fetch('/data/public-year.json')
      .then((r) => (r.ok ? (r.json() as Promise<PublicYear>) : Promise.reject(new Error(String(r.status)))))
      .then((data) => live && setLoad({ status: 'ready', data }))
      .catch(() => live && setLoad({ status: 'failed' }))
    return () => {
      live = false
    }
  }, [])
  return load
}

/** The signed-in visitor's own photographed deploys this year, from their most recently updated sites. */
function useOwnFrames(year: number): OwnLoad {
  const [load, setLoad] = useState<OwnLoad>({ status: 'signed_out' })
  useEffect(() => {
    const token = loadToken(window.sessionStorage)
    if (!token) return
    const controller = new AbortController()
    const live = (): boolean => !controller.signal.aborted
    const opts = { fetcher: (input: string, init?: RequestInit) => fetch(input, { ...init, signal: controller.signal }) }
    setLoad({ status: 'reading', frames: [] })
    void (async () => {
      try {
        const sites = activeSites(await listSites(token, opts), year).slice(0, OWN_SITES)
        const read: { site: Site; deploys: Deploy[] }[] = []
        for (const site of sites) {
          read.push({ site, deploys: await listDeploysSince(site.id, `${year}-01-01T00:00:00Z`, token, opts) })
          if (live()) setLoad({ status: 'reading', frames: ownFramesFrom(read, MAX_FRAMES) })
        }
        const frames = ownFramesFrom(read, MAX_FRAMES)
        if (live()) setLoad(frames.length > 0 ? { status: 'ready', frames } : { status: 'empty' })
      } catch (error: unknown) {
        if (!live() || isAbort(error)) return
        if (error instanceof NetlifyApiError && error.code === 'unauthorized') {
          signOut(window.sessionStorage)
          setLoad({ status: 'signed_out' })
        } else {
          setLoad({ status: 'failed' })
        }
      }
    })()
    return () => controller.abort()
  }, [year])
  return load
}

/** Which reel the home page plays: the visitor's own once it is read, otherwise the public one. */
export function useReel(year: number): { publicYear: PublicLoad; own: OwnLoad; showOwn: boolean } {
  const publicYear = usePublicYear()
  const own = useOwnFrames(year)
  // Switch only once the read is finished, so the reel never changes under someone mid-play.
  const showOwn = own.status === 'ready'
  return { publicYear, own, showOwn }
}
