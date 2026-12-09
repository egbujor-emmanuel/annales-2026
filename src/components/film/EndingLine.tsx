import { useEffect, useState } from 'react'
import { callApi } from '../../lib/apiClient'
import { explainResponse } from '../../lib/contract'
import { Link } from '../../router'

type Line = { status: 'loading' } | { status: 'done'; line: string | null } | { status: 'failed' }

interface EndingLineProps {
  before: string
  after: string
}

/**
 * One sentence from AI Gateway's vision model on how the site changed between its first and latest photographed
 * version. Same endpoint, cache and spend ledger as the redesign sentences; when AI is paused the act says so.
 */
export function EndingLine({ before, after }: EndingLineProps) {
  const [line, setLine] = useState<Line>({ status: 'loading' })
  useEffect(() => {
    let live = true
    // Abort on unmount, so an abandoned explanation isn't still paid for.
    const controller = new AbortController()
    setLine({ status: 'loading' })
    callApi('/api/explain', explainResponse, { before, after }, undefined, controller.signal).then((r) => {
      if (live) setLine(r.ok ? { status: 'done', line: r.data.line } : { status: 'failed' })
    })
    return () => {
      live = false
      controller.abort()
    }
  }, [before, after])

  if (line.status === 'loading') {
    return (
      <p className="entry mt-8 text-cinis" role="status">
        Asking the AI what changed between them…
      </p>
    )
  }
  if (line.status === 'done' && line.line) {
    return (
      <p className="entry mt-8 !max-w-[46ch]">
        {line.line}{' '}
        <Link href="/how#ai" className="ai-mark link">
          Written by AI
        </Link>
      </p>
    )
  }
  return <p className="mt-8 text-cap text-cinis">The written comparison is paused right now; both versions are shown as Netlify photographed them.</p>
}
