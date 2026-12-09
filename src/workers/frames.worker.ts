/// <reference lib="webworker" />
import { toGray } from '../lib/gray'
import { rankRedesigns, type Frame, type Redesign } from '../lib/visualDiff'

export const FRAME_W = 48
export const FRAME_H = 30

export interface FramesRequest {
  coats: { id: string; url: string }[]
  top: number
}

export type FramesMessage =
  | { type: 'progress'; done: number; total: number }
  | { type: 'result'; redesigns: Redesign[]; compared: number; unreadable: number }
  | { type: 'error'; reason: 'no_offscreen_canvas' | 'worker_crash' }

const CONCURRENCY = 4

async function readFrame(id: string, url: string): Promise<Frame | null> {
  try {
    const res = await fetch(url, { mode: 'cors', credentials: 'omit' })
    if (!res.ok) return null
    const bitmap = await createImageBitmap(await res.blob(), { resizeWidth: FRAME_W, resizeHeight: FRAME_H, resizeQuality: 'medium' })
    const canvas = new OffscreenCanvas(FRAME_W, FRAME_H)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    ctx.drawImage(bitmap, 0, 0, FRAME_W, FRAME_H)
    bitmap.close()
    return { id, gray: toGray(ctx.getImageData(0, 0, FRAME_W, FRAME_H).data, FRAME_W, FRAME_H) }
  } catch {
    return null
  }
}

self.onmessage = async (event: MessageEvent<FramesRequest>) => {
  const post = (m: FramesMessage): void => self.postMessage(m)
  if (typeof OffscreenCanvas === 'undefined') {
    post({ type: 'error', reason: 'no_offscreen_canvas' })
    return
  }
  const { coats, top } = event.data
  const frames: (Frame | null)[] = new Array(coats.length).fill(null)
  let next = 0
  let done = 0
  const work = async (): Promise<void> => {
    for (let i = next++; i < coats.length; i = next++) {
      frames[i] = await readFrame(coats[i].id, coats[i].url)
      done += 1
      if (done % 4 === 0 || done === coats.length) post({ type: 'progress', done, total: coats.length })
    }
  }
  // A rejection in an async onmessage never reaches the page's worker.onerror, so it is reported here.
  try {
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, coats.length) }, work))
    const readable = frames.filter((f): f is Frame => f !== null)
    post({
      type: 'result',
      redesigns: rankRedesigns(readable, FRAME_W, FRAME_H, { top, minGap: 1, threshold: 0.15 }),
      compared: readable.length,
      unreadable: coats.length - readable.length,
    })
  } catch {
    post({ type: 'error', reason: 'worker_crash' })
  }
}
