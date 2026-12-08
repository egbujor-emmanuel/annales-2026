import { useEffect, useState } from 'react'
import { loadToken, readFragment, saveToken, signOut } from '../lib/auth'
import { loadYear, type LoadState } from '../lib/loader'
import { NetlifyApiError, listMembers } from '../lib/netlifyApi'
import type { Member } from '../lib/types'

export type YearState =
  | { status: 'signed_out'; reason?: 'denied' | 'state_mismatch' | 'malformed' | 'expired' }
  | { status: 'loading'; load: LoadState | null }
  | { status: 'ready'; load: LoadState; members: Member[] }
  | { status: 'error'; message: string }

const store = (): Storage => window.sessionStorage

/** Takes the token from the OAuth fragment (then strips it from the URL), and reads the year progressively. */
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
    loadYear(token, year, {
      signal: controller.signal,
      onProgress: (load) => !controller.signal.aborted && setState({ status: 'loading', load }),
    })
      .then(async (load) => {
        const members = (await Promise.all(load.accounts.map((a) => listMembers(a.slug, token).catch(() => [] as Member[])))).flat()
        if (!controller.signal.aborted) setState({ status: 'ready', load, members })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        if (error instanceof NetlifyApiError && error.code === 'unauthorized') {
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
