import { useEffect, useState } from 'react'
import { callApi } from '../../lib/apiClient'
import { explainResponse } from '../../lib/contract'
import { Link } from '../../router'

type Line = { status: 'loading' } | { status: 'done'; line: string | null } | { status: 'failed' }

interface EndingLineProps {
  before: string
  after: string
  /** The pixel verdict on this pair: undefined while comparing, null when it couldn't be compared. */
  changed: boolean | null | undefined
  /** When this exact pair is a redesign already shown above: that redesign's date, so the ending points back instead of repeating it. */
  sameAs?: string | null
}

/**
 * One sentence on how the site changed between its first and latest photographed version. The pixel comparison
 * decides whether it changed; only then is AI Gateway's vision model asked to describe the change. When the two
 * look alike the act says so in plain words and nothing is spent.
 */
export function EndingLine({ before, after, changed, sameAs = null }: EndingLineProps) {
  if (changed === undefined) {
    return (
      <p className="entry mt-8 text-cinis" role="status">
        Comparing the two versions…
      </p>
    )
  }
  if (changed === false) {
    return <p className="entry mt-8 !max-w-[46ch]">Side by side the layout is the same: no change between them was big enough to count as a redesign.</p>
  }
  if (sameAs) return <p className="entry mt-8 !max-w-[46ch]">These two are the redesign of {sameAs} shown above: the only change big enough to count.</p>
  return <Described before={before} after={after} />
}

function Described({ before, after }: { before: string; after: string }) {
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
          Read by AI
        </Link>
      </p>
    )
  }
  return <p className="mt-8 text-cap text-cinis">The written comparison is paused right now; both versions are shown as Netlify photographed them.</p>
}
