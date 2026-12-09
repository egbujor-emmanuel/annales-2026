import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import Lenis from 'lenis'
import { useEffect, useState } from 'react'

gsap.registerPlugin(ScrollTrigger, useGSAP)

export { gsap, ScrollTrigger, useGSAP }

const QUERY = '(prefers-reduced-motion: reduce)'

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(QUERY).matches
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(prefersReducedMotion)
  useEffect(() => {
    const mq = window.matchMedia(QUERY)
    const on = (): void => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return reduced
}

let activeLenis: Lenis | null = null

/** Scrolls through Lenis when it's running, so its easing doesn't fight a direct jump. */
export function scrollToY(top: number): void {
  if (activeLenis) activeLenis.scrollTo(top, { immediate: true })
  else window.scrollTo({ top, behavior: 'auto' })
}

/** Lenis driven by GSAP's ticker so ScrollTrigger and smooth scroll share one clock. Off for reduced motion. */
export function useSmoothScroll(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return
    const lenis = new Lenis({ autoRaf: false, lerp: 0.12 })
    activeLenis = lenis
    lenis.on('scroll', ScrollTrigger.update)
    const tick = (time: number): void => lenis.raf(time * 1000)
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)
    return () => {
      gsap.ticker.remove(tick)
      // GSAP's default: smooth over frames longer than 500ms by treating them as 33ms.
      gsap.ticker.lagSmoothing(500, 33)
      if (activeLenis === lenis) activeLenis = null
      lenis.destroy()
    }
  }, [enabled])
}

export const COAT_FADE_S = 0.42
export const GHOSTS = [1, 0.14, 0.1, 0.07, 0.04] as const
