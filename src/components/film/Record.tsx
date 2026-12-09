import { useState } from 'react'
import { callApi, failureText } from '../../lib/apiClient'
import { shareCreated, type SharePayload } from '../../lib/contract'
import { Chapter } from './Chapter'

type Phase = { status: 'idle' } | { status: 'sending' } | { status: 'done'; url: string; copied: boolean } | { status: 'failed'; text: string }

export function RecordChapter({ payload, waiting }: { payload: SharePayload | null; waiting: string | null }) {
  const [phase, setPhase] = useState<Phase>({ status: 'idle' })

  const publish = async (): Promise<void> => {
    if (!payload || waiting) return
    setPhase({ status: 'sending' })
    const r = await callApi('/api/share', shareCreated, payload)
    setPhase(
      r.ok
        ? { status: 'done', url: `${window.location.origin}/r/${r.data.id}`, copied: false }
        : { status: 'failed', text: failureText(r.status, 'The record wasn’t saved') },
    )
  }

  const copy = async (url: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(url)
      setPhase({ status: 'done', url, copied: true })
    } catch {
      setPhase({ status: 'done', url, copied: false })
    }
  }

  return (
    <Chapter id="record" title="Keep this year.">
      <p className="measure mt-4 text-cinis">
        Publish a page for this year that anyone with the link can open: the time-lapse of {payload?.siteName ?? 'your main site'}
        {payload && payload.redesigns.length > 0 ? ', its redesigns,' : ''} and its totals. Nothing else from your account goes on it.
      </p>
      {phase.status !== 'done' && (
        <div className="mt-8">
          <button type="button" className="btn-primary" onClick={publish} disabled={!payload || waiting !== null || phase.status === 'sending'}>
            {phase.status === 'sending' ? 'Publishing…' : 'Publish my record'}
          </button>
          {!payload && <p className="mt-3 text-cap text-cinis">This site has no screenshots this year, so there’s nothing to publish.</p>}
          {payload && waiting && <p className="mt-3 text-cap text-cinis">{waiting}</p>}
          {phase.status === 'failed' && (
            <p role="alert" className="mt-3 text-cap text-cinis">
              {phase.text}
            </p>
          )}
        </div>
      )}
      {phase.status === 'done' && (
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <a className="link text-entry" href={phase.url}>
            {phase.url.replace(/^https?:\/\//, '')}
          </a>
          <button type="button" className="btn-quiet" onClick={() => copy(phase.url)}>
            {phase.copied ? 'Copied' : 'Copy link'}
          </button>
        </div>
      )}
    </Chapter>
  )
}
