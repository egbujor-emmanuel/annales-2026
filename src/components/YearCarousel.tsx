import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'

// Adapted from "3D Curved Carousel" by kedhareswer on 21st.dev
// (21st.dev/@kedhareswer/components/3d-curved-carousel): one WebGL canvas, the centre card
// reads flat and the outer ones bend through a lens with a chromatic fringe. Changes here:
// landscape cards for Netlify's 960x600 deploy screenshots, autoplay through the year with a
// pause control, no grain or embedded font, styles moved to index.css.

export interface YearSlide {
  id: string
  /** Netlify's deploy screenshot (CORS-enabled CDN). */
  image: string
  alt: string
  kicker: string
  title: string
  caption?: string
  /** The deploy's own permanent address, opened from the caption. */
  href?: string
}

interface YearCarouselProps {
  slides: readonly YearSlide[]
  label: ReactNode
  /** Accessible name for the carousel region. */
  name: string
  /** Advance on its own until someone touches it. Off under reduced motion. */
  autoplay?: boolean
  className?: string
  style?: CSSProperties
  onChange?: (index: number) => void
}

const BEND = 0.4
const AUTO_MS = 2400
const HOLD_LAST_MS = 4200
const SCREEN_ASPECT = 1.6

// #region motion
export function wrap(i: number, n: number): number {
  return n > 0 ? ((i % n) + n) % n : 0
}

/** Signed distance of slide i from the scroll position, the short way round a loop of n. */
export function offsetOf(i: number, pos: number, n: number): number {
  if (n <= 0) return 0
  return wrap(i - pos + n / 2, n) - n / 2
}

/** Where a flick comes to rest: the nearest whole slide past the release, at most `max` away. */
export function restFor(pos: number, velocity: number, max = 3): number {
  return Math.round(pos + Math.max(-max, Math.min(max, velocity * 0.18)))
}

/** One step of a critically damped spring (slides, slides/s, seconds). */
export function springStep(pos: number, vel: number, target: number, dt: number, omega = 11): [number, number] {
  const a = (target - pos) * omega * omega - vel * 2 * omega
  const v = vel + a * dt
  return [pos + v * dt, v]
}

/** Card size for a stage of w x h: landscape cards shaped like a deploy screenshot. */
export function cardSize(w: number, h: number): [number, number] {
  const cw = Math.min(w < 640 ? w * 0.74 : w * 0.31, h * 0.5 * SCREEN_ASPECT)
  return [Math.round(cw), Math.round(cw / SCREEN_ASPECT)]
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n)
}
// #endregion

const VERT =
  'attribute vec2 aPos;' +
  'uniform vec2 uRes;uniform vec2 uSize;uniform float uX;uniform float uBend;uniform float uVel;uniform float uIntro;uniform float uLift;' +
  'varying vec2 vUv;varying float vX;' +
  'void main(){' +
  'vec2 p=vec2(uX+(aPos.x-.5)*uSize.x,(aPos.y-.5)*uSize.y);' +
  'p.y-=(1.-uIntro)*uSize.y*.9;' +
  'vec2 n=p/(uRes*.5);' +
  'float x=clamp(n.x,-1.4,1.4);' +
  'n.y*=1.+uBend*x*x;' +
  'n.y+=uVel*.05*sin(aPos.x*3.14159)*(aPos.y-.5);' +
  'n.x*=1.-.06*uBend*x*x;n.y+=uLift;' +
  'vUv=aPos;vX=x;' +
  'gl_Position=vec4(n,0.,1.);}'

const FRAG =
  'precision highp float;' +
  'uniform sampler2D uTex;uniform vec2 uSize;uniform float uAspect;uniform float uVel;uniform float uIntro;uniform float uShift;uniform float uReady;' +
  'varying vec2 vUv;varying float vX;' +
  'float box(vec2 q,vec2 b,float r){vec2 d=abs(q)-b+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}' +
  'void main(){' +
  'float a=uSize.x/uSize.y;vec2 uv=vUv-.5;' +
  'if(uAspect>a)uv.x*=a/uAspect;else uv.y*=uAspect/a;' +
  'uv=uv/1.02+.5;uv.x+=uShift;' +
  'float ca=(.0012+.0045*vX*vX)*(1.+abs(uVel)*1.2);' +
  'vec3 c=vec3(texture2D(uTex,uv+vec2(ca,0.)).r,texture2D(uTex,uv).g,texture2D(uTex,uv-vec2(ca,0.)).b);' +
  'c=mix(vec3(.11,.11,.12),c,uReady);' +
  'c*=1.-.42*min(1.,vX*vX);' +
  'float d=box((vUv-.5)*uSize,uSize*.5,10.);' +
  'float rim=smoothstep(-5.,0.,d);' +
  'c+=rim*.10;' +
  'float al=smoothstep(.75,-.75,d)*uIntro;' +
  'gl_FragColor=vec4(c*al,al);}'

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type) as WebGLShader
  gl.shaderSource(s, src)
  gl.compileShader(s)
  return s
}

/** A (segX x segY) grid of quads as triangles, positions 0..1. */
function grid(segX: number, segY: number): Float32Array {
  const out: number[] = []
  for (let y = 0; y < segY; y++)
    for (let x = 0; x < segX; x++) {
      const x0 = x / segX, x1 = (x + 1) / segX, y0 = y / segY, y1 = (y + 1) / segY
      out.push(x0, y0, x1, y0, x0, y1, x0, y1, x1, y0, x1, y1)
    }
  return new Float32Array(out)
}

/** The caption, mounted fresh per slide and flipped on the next frame so it rises in. */
function Copy({ slide, shown }: { slide: YearSlide; shown: boolean }) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!shown) return
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setOn(true)))
    return () => cancelAnimationFrame(id)
  }, [shown])
  return (
    <div className={`ycar-copy${on ? ' ycar-in' : ''}`}>
      <span className="ycar-kicker">{slide.kicker}</span>
      <p className="ycar-title">
        <span className="ycar-line">{slide.title}</span>
      </p>
      {slide.caption || slide.href ? (
        <span className="ycar-cap">
          <span className="ycar-cap-text">{slide.caption}</span>
          {slide.href ? (
            <>
              {slide.caption ? ' ' : null}
              <a href={slide.href} target="_blank" rel="noopener noreferrer" className="link-dark">
                Open this deploy
              </a>
            </>
          ) : null}
        </span>
      ) : null}
    </div>
  )
}

export function YearCarousel({ slides, label, name, autoplay = true, className = '', style, onChange }: YearCarouselProps) {
  const n = slides.length
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [index, setIndex] = useState(0)
  const [shown, setShown] = useState(false)
  const [noGL, setNoGL] = useState(false)
  const [playing, setPlaying] = useState(autoplay)
  const [reduced, setReduced] = useState(false)
  const api = useRef({ go: (_d: number) => {} })
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])
  // The WebGL scene depends on which images play, not on the array's identity: parents rebuild
  // `slides` as data streams in, and a fresh array with the same frames must not restart the scene.
  // Screenshot URLs never contain spaces, so a space-joined key is lossless.
  const imagesKey = slides.map((s) => s.image).join(' ')
  const images = useMemo(() => (imagesKey ? imagesKey.split(' ') : []), [imagesKey])

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(mq.matches)
    const on = (): void => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  // Autoplay: one coat at a time, a longer hold on the last one, then round again.
  useEffect(() => {
    if (!playing || reduced || n < 2 || !shown) return
    const id = window.setTimeout(() => api.current.go(1), index === n - 1 ? HOLD_LAST_MS : AUTO_MS)
    return () => window.clearTimeout(id)
  }, [playing, reduced, n, index, shown])

  useEffect(() => {
    const canvas = canvasRef.current
    const root = rootRef.current
    if (!canvas || !root || n === 0) return
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: true, alpha: true })
    if (!gl) {
      setNoGL(true)
      setShown(true)
      return
    }
    const reducedMq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const prog = gl.createProgram() as WebGLProgram
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT))
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG))
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      setNoGL(true)
      setShown(true)
      return
    }
    gl.useProgram(prog)
    const mesh = grid(36, 12)
    const buf = gl.createBuffer() as WebGLBuffer
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'aPos')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const u: Record<string, WebGLUniformLocation | null> = {}
    for (const k of ['uRes', 'uSize', 'uX', 'uBend', 'uVel', 'uIntro', 'uTex', 'uAspect', 'uShift', 'uReady', 'uLift']) u[k] = gl.getUniformLocation(prog, k)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)

    let disposed = false
    // The scene starts on the first frame, so the caption and counter must too.
    setIndex(0)
    const tex = images.map((src) => {
      const t = gl.createTexture() as WebGLTexture
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([28, 28, 30, 255]))
      for (const [p, v] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ])
        gl.texParameteri(gl.TEXTURE_2D, p, v)
      const entry = { t, aspect: SCREEN_ASPECT, ready: false }
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.decoding = 'async'
      img.onload = () => {
        if (disposed) return
        gl.bindTexture(gl.TEXTURE_2D, t)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
        entry.aspect = img.naturalWidth / img.naturalHeight
        entry.ready = true
        kick()
      }
      // A screenshot that won't load stays a plain card; the caption's link still opens that deploy.
      img.onerror = () => {
        if (!disposed) kick()
      }
      img.src = src
      return entry
    })

    let W = 1, H = 1, cw = 1, ch = 1, gap = 1
    let pos = 0, vel = 0, target = 0
    let intro = reducedMq.matches ? 1 : 0
    let introStart = -1
    let dragging = false, dragX = 0, dragPos = 0, lastX = 0, lastT = 0, flick = 0
    let raf = 0, last = 0, visible = true, current = 0

    const resize = (w: number, h: number): void => {
      W = Math.max(1, w)
      H = Math.max(1, h)
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(W * dpr)
      canvas.height = Math.round(H * dpr)
      ;[cw, ch] = cardSize(W, H)
      gap = cw * 0.12
      gl.viewport(0, 0, canvas.width, canvas.height)
      kick()
    }

    const draw = (): void => {
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform2f(u.uRes, W, H)
      gl.uniform2f(u.uSize, cw, ch)
      gl.uniform1f(u.uBend, BEND)
      gl.uniform1f(u.uVel, reducedMq.matches ? 0 : Math.max(-1, Math.min(1, vel * 0.12)))
      gl.uniform1f(u.uLift, W < 640 ? 0.22 : 0.12)
      const step = cw + gap
      for (let i = 0; i < n; i++) {
        const d = n < 3 ? i - pos : offsetOf(i, pos, n)
        const x = d * step
        if (Math.abs(x) > W * 0.5 + step * 1.5) continue
        const t = Math.max(0, Math.min(1, (intro - Math.abs(d) * 0.12) / 0.6))
        const e = 1 - Math.pow(1 - t, 3)
        gl.bindTexture(gl.TEXTURE_2D, tex[i].t)
        gl.uniform1f(u.uX, x)
        gl.uniform1f(u.uIntro, e)
        gl.uniform1f(u.uAspect, tex[i].aspect)
        gl.uniform1f(u.uReady, tex[i].ready ? 1 : 0)
        gl.uniform1f(u.uShift, Math.max(-0.03, Math.min(0.03, -d * 0.02)))
        gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 2)
      }
    }

    const frame = (now: number): void => {
      raf = 0
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60
      last = now
      if (intro < 1) {
        if (introStart < 0) introStart = now
        intro = Math.min(1.5, (now - introStart) / 1100)
        if (intro >= 1.5) intro = 1
      }
      if (!dragging) {
        if (reducedMq.matches) {
          pos = target
          vel = 0
        } else [pos, vel] = springStep(pos, vel, target, dt)
      }
      const idx = wrap(Math.round(pos), n)
      if (idx !== current) {
        current = idx
        setIndex(idx)
        onChangeRef.current?.(idx)
      }
      draw()
      const settled = !dragging && Math.abs(target - pos) < 0.0005 && Math.abs(vel) < 0.001 && (intro >= 1 || reducedMq.matches)
      if (settled) {
        pos = target
        draw()
        last = 0
      } else if (visible) raf = requestAnimationFrame(frame)
    }

    function kick(): void {
      if (!raf && visible && !disposed) raf = requestAnimationFrame(frame)
    }

    // Short histories (under 3) don't loop: clamp instead of wrapping round.
    const clampTarget = (t: number): number => (n < 3 ? Math.max(0, Math.min(n - 1, t)) : t)
    api.current.go = (dir: number) => {
      const next = Math.round(target) + dir
      target = n < 3 ? wrap(next, n) : next
      kick()
    }

    const touched = (): void => setPlaying(false)
    const onDown = (e: PointerEvent): void => {
      if (e.button !== 0) return
      touched()
      dragging = true
      dragX = lastX = e.clientX
      lastT = e.timeStamp
      dragPos = pos
      flick = 0
      canvas.setPointerCapture(e.pointerId)
      kick()
    }
    const onMove = (e: PointerEvent): void => {
      if (!dragging) return
      const step = cw + gap
      const dts = Math.max(1, e.timeStamp - lastT) / 1000
      flick = flick * 0.6 + (-(e.clientX - lastX) / step / dts) * 0.4
      vel = flick
      lastX = e.clientX
      lastT = e.timeStamp
      pos = dragPos - (e.clientX - dragX) / step
      kick()
    }
    const onUp = (): void => {
      if (!dragging) return
      dragging = false
      target = clampTarget(restFor(pos, flick))
      vel = flick
      kick()
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'ArrowRight') api.current.go(1)
      else if (e.key === 'ArrowLeft') api.current.go(-1)
      else return
      touched()
      e.preventDefault()
    }
    const onMotion = (): void => kick()

    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onUp)
    root.addEventListener('keydown', onKey)
    reducedMq.addEventListener('change', onMotion)

    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect
      resize(r.width, r.height)
    })
    ro.observe(root)
    const io = new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting
      if (visible) {
        setShown(true)
        kick()
      }
    })
    io.observe(root)
    // The GPU can drop the context (driver reset, too many tabs). Fall back to the plain image instead of a blank box.
    const onLost = (e: Event): void => {
      e.preventDefault()
      disposed = true
      cancelAnimationFrame(raf)
      setNoGL(true)
    }
    canvas.addEventListener('webglcontextlost', onLost)

    return () => {
      canvas.removeEventListener('webglcontextlost', onLost)
      disposed = true
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      root.removeEventListener('keydown', onKey)
      reducedMq.removeEventListener('change', onMotion)
      for (const t of tex) gl.deleteTexture(t.t)
      gl.deleteBuffer(buf)
      gl.deleteProgram(prog)
    }
  }, [n, images])

  const slide = slides[index] ?? slides[0]
  if (!slide) return null
  const step = (dir: number): void => {
    setPlaying(false)
    api.current.go(dir)
  }

  return (
    <div
      ref={rootRef}
      className={`ycar-root ${className}`}
      style={style}
      tabIndex={0}
      role="region"
      aria-roledescription="carousel"
      aria-label={name}
    >
      <canvas ref={canvasRef} className="ycar-canvas" aria-hidden="true" />
      {noGL ? <img className="ycar-fallback" src={slide.image} alt={slide.alt} /> : null}
      <p className="sr-only" aria-live={playing && !reduced ? 'off' : 'polite'}>
        {slide.alt}
      </p>
      <div className="ycar-top">
        <span>{label}</span>
        <span>Drag through the year</span>
      </div>
      <Copy key={slide.id} slide={slide} shown={shown} />
      <div className="ycar-ctl">
        <span className="ycar-count">
          {pad2(index + 1)} <i>/ {pad2(n)}</i>
        </span>
        <span className="ycar-bar" aria-hidden="true">
          <span style={{ transform: `scaleX(${(index + 1) / n})` }} />
        </span>
        <div className="ycar-btns">
          {!reduced && n > 1 && (
            <button type="button" className="ycar-btn ycar-btn-text" onClick={() => setPlaying((p) => !p)}>
              {playing ? 'Pause' : 'Play'}
            </button>
          )}
          <button type="button" className="ycar-btn" aria-label="Previous deploy" onClick={() => step(-1)} disabled={n < 2}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <button type="button" className="ycar-btn" aria-label="Next deploy" onClick={() => step(1)} disabled={n < 2}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )
}
