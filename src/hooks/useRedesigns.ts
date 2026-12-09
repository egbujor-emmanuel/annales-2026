import { useEffect, useState } from 'react'
import type { Coat } from '../lib/timeline'
import type { Redesign } from '../lib/visualDiff'
import type { FramesMessage, FramesRequest } from '../workers/frames.worker'

export type RedesignState =
  | { status: 'idle' }
  | { status: 'reading'; done: number; total: number }
  | { status: 'done'; redesigns: Redesign[]; compared: number; unreadable: number }
  | { status: 'unsupported' }
  | { status: 'failed' }

/**
 * Whether two compared screenshots differ enough to count as a redesign: undefined while comparing, null when it
 * can't be known (no worker, or a screenshot didn't load).
 */
export function changeVerdict(state: RedesignState): boolean | null | undefined {
  if (state.status === 'idle' || state.status === 'reading') return undefined
  if (state.status !== 'done' || state.compared < 2) return null
  return state.redesigns.length > 0
}

/** Compares consecutive screenshots in a Web Worker (0 credits, nothing leaves the browser but CDN fetches). */
export function useRedesigns(coats: readonly Coat[], top = 3): RedesignState {
  const key = coats.map((c) => c.id).join(',')
  // The state remembers which coat list it describes, so a site switch never shows the old site's result.
  const [tagged, setTagged] = useState<{ key: string; state: RedesignState }>({ key: '', state: { status: 'idle' } })

  useEffect(() => {
    const setState = (state: RedesignState): void => setTagged({ key, state })
    if (coats.length < 2) {
      setState({ status: 'done', redesigns: [], compared: coats.length, unreadable: 0 })
      return
    }
    if (typeof Worker === 'undefined') {
      setState({ status: 'unsupported' })
      return
    }
    const worker = new Worker(new URL('../workers/frames.worker.ts', import.meta.url), { type: 'module' })
    setState({ status: 'reading', done: 0, total: coats.length })
    worker.onmessage = (e: MessageEvent<FramesMessage>) => {
      const m = e.data
      if (m.type === 'progress') setState({ status: 'reading', done: m.done, total: m.total })
      else if (m.type === 'result') setState({ status: 'done', redesigns: m.redesigns, compared: m.compared, unreadable: m.unreadable })
      else setState({ status: 'failed' })
    }
    worker.onerror = () => setState({ status: 'failed' })
    worker.onmessageerror = () => setState({ status: 'failed' })
    const request: FramesRequest = { coats: coats.map((c) => ({ id: c.id, url: c.screenshot })), top }
    worker.postMessage(request)
    return () => worker.terminate()
    // key captures the coat list identity
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, top])

  return tagged.key === key ? tagged.state : { status: 'reading', done: 0, total: coats.length }
}
