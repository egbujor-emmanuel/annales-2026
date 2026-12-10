import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ScrollTrigger, useGSAP, useReducedMotion } from '../../motion'

// Adapted from "Perspective Tunnel Hero" by daiwiikharihar on 21st.dev
// (21st.dev/@daiwiikharihar/components/perspective-tunnel-hero): cards on a golden-angle
// spiral fly from deep in the screen towards the camera. Changes here: driven by ordinary page
// scroll through GSAP ScrollTrigger instead of capturing the wheel, landscape cards for
// Netlify's 960x600 deploy screenshots, no framer-motion, no glow or grid, a still collage
// under reduced motion.

/** Decorative: the tunnel's words say what the frames are, so the images carry no alt text. */
export interface TunnelFrame {
  id: string
  src: string
}

interface TunnelProps {
  frames: readonly TunnelFrame[]
  children: ReactNode
  /** Shown near the bottom of the first screen, in front of the cards (e.g. what was read from Netlify). */
  footer?: ReactNode
  hint?: string
}

const GOLDEN_ANGLE = 137.5 * (Math.PI / 180)
/** Scroll length of the fly-through, in viewport heights. */
const RUN_VH = 210
/** How much of the run each card spends travelling; the rest staggers their starts. */
const SPAN = 0.55
/** Where the flight starts at the top of the page, so the first cards are already in the distance. */
const HEAD_START = 0.16

interface Stage {
  width: number
  height: number
  mobile: boolean
}

function placement(i: number, stage: Stage) {
  const angle = i * GOLDEN_ANGLE
  const rx = 0.28 + (i % 3) * 0.08
  const ry = 0.26 + (i % 2) * 0.09
  return {
    x: Math.cos(angle) * stage.width * rx,
    y: Math.sin(angle) * stage.height * ry,
    rot: (i % 2 === 0 ? 1 : -1) * (2 + (i % 4)),
  }
}

/** How much the opening title grows over the run: 18% on wide screens, 4% on phones, so it never passes the edges. */
const TITLE_GROWTH = 0.18
const TITLE_GROWTH_MOBILE = 0.04

/** Depth and opacity of card `i` of `n` at scroll progress `p` (0..1). */
export function cardAt(i: number, n: number, p: number, mobile: boolean): { z: number; opacity: number } {
  const start = (i / Math.max(1, n)) * (1 - SPAN)
  const local = Math.min(1, Math.max(0, (p - start) / SPAN))
  const far = mobile ? -1200 : -1700
  const near = mobile ? 350 : 500
  const opacity = local < 0.18 ? local / 0.18 : local > 0.82 ? Math.max(0, (0.98 - local) / 0.16) : 1
  return { z: far + (near - far) * local, opacity }
}

export function Tunnel({ frames, children, footer, hint = 'Scroll to fly through your year' }: TunnelProps) {
  const reduced = useReducedMotion()
  const root = useRef<HTMLDivElement>(null)
  const cards = useRef<(HTMLDivElement | null)[]>([])
  const title = useRef<HTMLDivElement>(null)
  const hintRef = useRef<HTMLParagraphElement>(null)
  const [stage, setStage] = useState<Stage>({ width: 1440, height: 900, mobile: false })

  useEffect(() => {
    const measure = (): void => setStage({ width: window.innerWidth, height: window.innerHeight, mobile: window.innerWidth < 768 })
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  const cardWidth = stage.mobile ? Math.max(150, Math.min(210, stage.width * 0.46)) : Math.max(220, Math.min(320, stage.width * 0.2))

  const paint = (scroll: number): void => {
    const n = frames.length
    const p = HEAD_START + scroll * (1 - HEAD_START)
    cards.current.forEach((el, i) => {
      if (!el) return
      const { x, y, rot } = placement(i, stage)
      const { z, opacity } = reduced ? { z: -500 - (i % 5) * 160, opacity: 0.92 } : cardAt(i, n, p, stage.mobile)
      el.style.transform = `translate3d(calc(-50% + ${x}px), calc(-50% + ${y}px), ${z}px) rotateZ(${rot}deg)`
      el.style.opacity = String(opacity)
    })
    // The title grows a little and stays: when the pin lets go it scrolls away with the page,
    // so the last stretch of the run is never an empty screen. A phone has no margin to grow into, so it barely grows.
    if (title.current && !reduced) title.current.style.transform = `scale(${1 + scroll * (stage.mobile ? TITLE_GROWTH_MOBILE : TITLE_GROWTH)})`
    if (hintRef.current) hintRef.current.style.opacity = String(Math.max(0, 1 - scroll * 8))
  }

  useGSAP(
    () => {
      paint(0)
      if (reduced || !root.current) return
      const trigger = ScrollTrigger.create({
        trigger: root.current,
        start: 'top top',
        end: 'bottom bottom',
        onUpdate: (self) => paint(self.progress),
      })
      return () => trigger.kill()
    },
    { dependencies: [frames, stage, reduced], revertOnUpdate: true },
  )

  return (
    <div ref={root} className="tunnel" style={{ height: reduced ? '100svh' : `${RUN_VH}svh` }}>
      <div className="tunnel-stage" style={{ perspective: stage.mobile ? '900px' : '1200px' }}>
        <div className="tunnel-space" aria-hidden="true">
          {frames.map((f, i) => (
            <div
              key={f.id}
              ref={(el) => {
                cards.current[i] = el
              }}
              className="tunnel-card"
              style={{ width: cardWidth, zIndex: i + 1, opacity: 0 }}
            >
              <img
                src={f.src}
                alt=""
                crossOrigin="anonymous"
                decoding="async"
                fetchPriority={i < 4 ? 'high' : 'auto'}
                draggable={false}
                // A card shows nothing until its screenshot arrives, so the first shot never opens on empty boxes.
                onLoad={(e) => e.currentTarget.parentElement?.classList.add('is-ready')}
              />
            </div>
          ))}
        </div>
        <div ref={title} className="tunnel-title">
          {children}
        </div>
        {footer && <div className="tunnel-foot">{footer}</div>}
        {!reduced && frames.length > 0 && (
          <p ref={hintRef} className="tunnel-hint">
            {hint}
          </p>
        )}
      </div>
    </div>
  )
}
