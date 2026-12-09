import { useEffect, useRef, useState } from 'react'
import { loadToken, readFragment, saveToken, signOut } from '../lib/auth'
import { filmCanStart, loadYear, type LoadState } from '../lib/loader'
import { NetlifyApiError, listMembers } from '../lib/netlifyApi'
import type { Member } from '../lib/types'

export type YearState =
  | { status: 'signed_out'; reason?: 'denied' | 'state_mismatch' | 'malformed' | 'expired' }
  | { status: 'loading'; load: LoadState | null }
  /** The film is playing. `complete` is false while later sites are still streaming in. */
  | { status: 'ready'; load: LoadState; members: Member[]; membersFailed: boolean; complete: boolean }
  | { status: 'error'; message: string }

const store = (): Storage => window.sessionStorage

/**
 * Takes the token from the OAuth fragment (then strips it from the URL), and reads the year progressively.
 * The film starts as soon as one site can carry it; the rest of the account streams in underneath.
 */
export function useYear(year: number): { state: YearState; signOut: () => void } {
  const [state, setState] = useState<YearState>({ status: 'loading', load: null })
  // Sign-out must stop a read that is still streaming, or its progress would paint the film back.
  const controllerRef = useRef<AbortController | null>(null)

  useEffect(() => {
    const fragment = readFragment(window.location.hash, store())
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname + window.location.search)
    if (fragment.kind === 'error') {
      setState({ status: 'signed_out', reason: fragment.reason })
      return
    }
    if (fragment.kind === 'token') saveToken(store(), fragment.token)
    const token = loadToken(store())
    if (!token) {
      setState({ status: 'signed_out' })
      return
    }

    const controller = new AbortController()
    controllerRef.current = controller
    let members: Member[] = []
    let membersFailed = false
    let membersAsked = false
    let started = false
    let shown: { load: LoadState; complete: boolean; members: Member[] } | null = null
    const show = (load: LoadState, complete: boolean): void => {
      if (controller.signal.aborted) return
      started = started || complete || filmCanStart(load)
      // Once the film plays it ignores per-page reading progress, so a page that adds no site changes nothing on screen.
      const same =
        started && shown !== null && shown.complete === complete && shown.members === members &&
        shown.load.siteYears === load.siteYears && shown.load.phase === load.phase && shown.load.sitesRead === load.sitesRead
      if (same) return
      shown = { load, complete, members }
      setState(started ? { status: 'ready', load, members, membersFailed, complete } : { status: 'loading', load })
    }
    let latest: LoadState | null = null
    loadYear(token, year, {
      signal: controller.signal,
      onProgress: (load) => {
        latest = load
        // Team names are fetched alongside the deploys, not after them.
        if (!membersAsked && load.accounts.length > 0) {
          membersAsked = true
          const asked = load.accounts.map((a) =>
            listMembers(a.slug, token).catch(() => {
              // The film says names are missing because the list didn't load, not that nobody was recorded.
              membersFailed = true
              return [] as Member[]
            }),
          )
          void Promise.all(asked).then((lists) => {
            members = lists.flat()
            if (latest) show(latest, latest.phase === 'done')
          })
        }
        show(load, false)
      },
    })
      .then((load) => show(load, true))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        const revoked = error instanceof NetlifyApiError && error.code === 'unauthorized'
        if (started && latest && !revoked) {
          // Keep the film that's already playing; its LoadState (phase not 'done') says the read stopped early.
          setState({ status: 'ready', load: latest, members, membersFailed, complete: true })
          controller.abort()
          return
        }
        if (revoked) {
          signOut(store())
          setState({ status: 'signed_out', reason: 'expired' })
        } else {
          setState({ status: 'error', message: 'Netlify didn’t answer. Check your connection and reload the page.' })
        }
        // Stop any read still in flight, so its progress can't paint over this outcome.
        controller.abort()
      })
    return () => controller.abort()
  }, [year])

  return {
    state,
    signOut: () => {
      controllerRef.current?.abort()
      signOut(store())
      setState({ status: 'signed_out' })
    },
  }
}
