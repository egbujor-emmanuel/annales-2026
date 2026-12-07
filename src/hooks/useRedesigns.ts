import { useEffect, useState } from 'react'
import type { Coat } from '../lib/timeline'
import type { Redesign } from '../lib/visualDiff'
import type { FramesMessage, FramesRequest } from '../workers/frames.worker'

export type RedesignState =
  | { status: 'idle' }
  | { status: 'reading'; done: number; total: number }
  | { status: 'done'; redesigns: Redesign[]; compared: number; unreadable: number }
  | { status: 'unsupported' }

/** Compares consecutive screenshots in a Web Worker (0 credits, nothing leaves the browser but CDN fetches). */
export function useRedesigns(coats: readonly Coat[], top = 3): RedesignState {
  const [state, setState] = useState<RedesignState>({ status: 'idle' })
  const key = coats.map((c) => c.id).join(',')

  useEffect(() => {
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
      else setState({ status: 'unsupported' })
    }
    worker.onerror = () => setState({ status: 'unsupported' })
    const request: FramesRequest = { coats: coats.map((c) => ({ id: c.id, url: c.screenshot })), top }
    worker.postMessage(request)
    return () => worker.terminate()
    // key captures the coat list identity
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, top])

  return state
}
