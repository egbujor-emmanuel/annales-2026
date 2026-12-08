import { useEffect, useState } from 'react'
import { loadToken, readFragment, saveToken, signOut } from '../lib/auth'
import { filmCanStart, loadYear, type LoadState } from '../lib/loader'
import { NetlifyApiError, listMembers } from '../lib/netlifyApi'
import type { Member } from '../lib/types'

export type YearState =
  | { status: 'signed_out'; reason?: 'denied' | 'state_mismatch' | 'malformed' | 'expired' }
  | { status: 'loading'; load: LoadState | null }
  /** The film is playing. `complete` is false while later sites are still streaming in. */
  | { status: 'ready'; load: LoadState; members: Member[]; complete: boolean }
  | { status: 'error'; message: string }

const store = (): Storage => window.sessionStorage

/**
 * Takes the token from the OAuth fragment (then strips it from the URL), and reads the year progressively.
 * The film starts as soon as one site can carry it; the rest of the account streams in underneath.
 */
export function useYear(year: number): { state: YearState; signOut: () => void } {
  const [state, setState] = useState<YearState>({ status: 'loading', load: null })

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
    let members: Member[] = []
    let membersAsked = false
    let started = false
    const show = (load: LoadState, complete: boolean): void => {
      if (controller.signal.aborted) return
      started = started || complete || filmCanStart(load)
      setState(started ? { status: 'ready', load, members, complete } : { status: 'loading', load })
    }
    let latest: LoadState | null = null
    loadYear(token, year, {
      signal: controller.signal,
      onProgress: (load) => {
        latest = load
        // Team names are fetched alongside the deploys, not after them.
        if (!membersAsked && load.accounts.length > 0) {
          membersAsked = true
          void Promise.all(load.accounts.map((a) => listMembers(a.slug, token).catch(() => [] as Member[]))).then((lists) => {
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
          setState({ status: 'ready', load: latest, members, complete: true })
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
      signOut(store())
      setState({ status: 'signed_out' })
    },
  }
}
