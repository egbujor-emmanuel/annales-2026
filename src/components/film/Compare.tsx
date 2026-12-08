import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

// Interaction model adapted from DiceUI's Compare Slider (21st.dev/@diceui/components/compare-slider):
// pointer capture on the frame, arrow keys step 1, Shift/Page keys step 10, Home/End jump.
// The slider role sits on the handle, not the frame, so both screenshots keep their alt text.

const START = 50
const STEP = 1
const SKIP = 10

interface Side {
  src: string
  alt: string
  label: string
}

interface CompareProps {
  before: Side
  after: Side
  /** Names the control for screen readers, e.g. "Compare tabula before and after". */
  label: string
}

const clamp = (v: number): number => Math.min(100, Math.max(0, v))

export function nextValue(key: string, shift: boolean, value: number): number | null {
  if (key === 'Home') return 0
  if (key === 'End') return 100
  const skip = shift || key === 'PageUp' || key === 'PageDown'
  const amount = skip ? SKIP : STEP
  if (key === 'ArrowLeft' || key === 'ArrowDown' || key === 'PageDown') return clamp(value - amount)
  if (key === 'ArrowRight' || key === 'ArrowUp' || key === 'PageUp') return clamp(value + amount)
  return null
}

/** One board, two coats: drag the line to wipe between the version before and the version after. */
export function Compare({ before, after, label }: CompareProps) {
  const [value, setValue] = useState(START)
  const frame = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)

  const moveTo = useCallback((clientX: number) => {
    const rect = frame.current?.getBoundingClientRect()
    if (!rect || rect.width === 0) return
    setValue(clamp(((clientX - rect.left) / rect.width) * 100))
  }, [])

  const onPointerDown = (e: PointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragging.current = true
    moveTo(e.clientX)
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>): void => {
    if (dragging.current) moveTo(e.clientX)
  }
  const onPointerEnd = (e: PointerEvent<HTMLDivElement>): void => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    dragging.current = false
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    const v = nextValue(e.key, e.shiftKey, value)
    if (v === null) return
    e.preventDefault()
    setValue(v)
  }

  const shown = Math.round(value)
  return (
    <div
      ref={frame}
      className="board compare cursor-ew-resize select-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      <img src={after.src} alt={after.alt} width={960} height={600} loading="lazy" decoding="async" crossOrigin="anonymous" draggable={false} />
      <img
        src={before.src}
        alt={before.alt}
        width={960}
        height={600}
        loading="lazy"
        decoding="async"
        crossOrigin="anonymous"
        draggable={false}
        style={{ clipPath: `inset(0 ${100 - value}% 0 0)` }}
      />
      <span aria-hidden="true" className="compare-tag left-2">
        {before.label}
      </span>
      <span aria-hidden="true" className="compare-tag right-2">
        {after.label}
      </span>
      <div className="compare-line" style={{ left: `${value}%` }} aria-hidden="true" />
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={shown}
        aria-valuetext={`${shown}% before, ${100 - shown}% after`}
        className="compare-knob"
        style={{ left: `${value}%` }}
        onKeyDown={onKeyDown}
      >
        <svg viewBox="0 0 20 12" width="20" height="12" aria-hidden="true">
          <path d="M6 1 1 6l5 5M14 1l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    </div>
  )
}
