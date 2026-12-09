# ANNALES design system

Build to this strictly. When something isn't covered here, choose the quieter option.

## The idea

Every year in Rome, the Pontifex Maximus painted that year's events on a whitened board, the *tabula dealbata*, and hung it outside his house for anyone to read. Each year was painted over with fresh lime, and the older writing showed faintly through.

Netlify works the same way. Every deploy is a fresh coat over the last one, and every earlier version is still there underneath. ANNALES is that board: your site's 2026 deploys, laid one coat over another, with the older coats ghosting through.

## Colour

Two quiet colours and one bold one. Lime plaster and carbon ink do the quiet work; one pigment says "look here".

The pigment is **minium**, the red Romans painted public notices in. Pompeii's walls still carry them: election notices and announcements lettered in red on whitewashed plaster (the *album*), and red headings are where the word *rubric* comes from. A bold red on lime white is the oldest public-record palette there is.

The red is rare on purpose. It appears only where the eye should go: the action you can take, and the "now" on the board. If two red things compete on one screen, one of them is wrong.

| Token | Hex | Role | Contrast |
|---|---|---|---|
| `calx` | `#EDEFEA` | Fresh lime plaster: the page | n/a |
| `calx-old` | `#D9DDD6` | Older coats: the board's rim, recessed wells, track of the year ruler | n/a |
| `atramentum` | `#000000` | Carbon ink: headings, numbers, primary text, deploy ticks | 18.1 on calx |
| `cinis` | `#4A504C` | Ash: secondary text, captions, axis text | 7.1 on calx, 6.0 on calx-old |
| `minium` | `#B8231A` | Red paint. Means "now" or "you can act": the primary button, the ruler's playhead, focus rings, the year numeral on `/year` (a rubric). Hover `#921B14` | 5.4 on calx; calx on it 5.4 |
| `sil` | `#7F520E` | Yellow ochre. Means only "this deploy failed": failure ticks, failure counts. Never red, so red never reads as an error | ≥ 4.5 on both plasters |

Rules:
- The ink is true black, not a tinted near-black.
- No gradients, no grain, no noise, no glassmorphism.
- Links are ink with a `cinis` underline that turns minium on hover, so the red stays rare.
- Shadows exist only on the board, as plaster thickness: one inset `0 0 0 10px calx-old` rim plus `0 1px 0 rgba(0,0,0,.18)` under it. Nothing else casts a shadow.

## Type

Two families, each with one job.

- **Public Sans Variable** (self-hosted with `@fontsource-variable/public-sans`): headings, numbers, UI, captions. It was drawn for public records (the US Web Design System), and the annales were the original public record. Numbers always use `font-variant-numeric: tabular-nums lining-nums`.
- **Newsreader Variable**, italic (self-hosted with `@fontsource-variable/newsreader`): only the chronicle entries. These are the one-sentence records written under each moment, such as *On 14 March you rebuilt the home page.* It reads as the written annal, set apart from the data around it.

The CSP is `font-src 'self'`, so fonts must never come from a CDN.

Scale (classic Bringhurst steps, rem at 16px):

| Step | Size | Use |
|---|---|---|
| `t-cap` | 0.875rem / 14px, 1.45 | Captions, axis months, deploy meta |
| `t-body` | 1.0625rem / 17px, 1.55 (sans) or 1.65 (serif) | Body copy |
| `t-entry` | 1.5rem / 24px, 1.4, Newsreader italic 400 | Chronicle entries |
| `t-h2` | 2.25rem / 36px, 1.1, weight 600, tracking -0.01em | Chapter headings |
| `t-num` | clamp(3rem, 7vw, 4.5rem), 1, weight 300, tracking -0.02em | Chapter figures (412 deploys) |
| `t-year` | clamp(5rem, 16vw, 10rem), 0.9, weight 200, tracking -0.04em | The year on `/year` |

- Sentence case everywhere. Never all caps, never tracked-out labels, no eyebrows above headings.
- Don't put one word of a heading in a different colour or style.
- Measure: body text is at most 62ch; chronicle entries at most 34ch.
- Text is left-aligned and ragged right. Never centred paragraphs, never justified.

## Layout

The board is the only bold thing. Everything around it is quiet, left-aligned, set on a 12-column grid with a 24px gutter (16px on mobile). Maximum width is 1280px.

### `/` (1440)

```
┌──────────────────────────────────────────────────────────────────────┐
│ Annales                                         How it works  Judges │
│                                                                      │
│ ╔══════════════════════════════════════╗   Netlify kept every        │
│ ║                                      ║   version of everything     │
│ ║   the board: deploy screenshots      ║   you shipped this year.    │
│ ║   laid coat over coat, playing       ║   Annales plays it back.    │
│ ║   through the year by itself         ║                             │
│ ║   (older coats ghost at 6–14%)       ║   [ Sign in with Netlify ]  │
│ ║                                      ║                             │
│ ╚══════════════════════════════════════╝   On 9 December this site   │
│  Jan Feb Mar … ║║ ║ ║║║ ║  ▲ … Dec          got its first board.     │
│  year ruler: one tick per deploy,          (chronicle entry for the  │
│  ▲ marks the coat on show                   frame on show, live)     │
│                                                                      │
│  Real 2026 deploys of public sites, read from Netlify.               │
└──────────────────────────────────────────────────────────────────────┘
```

- The board spans 7 of 12 columns. Text spans columns 9 to 12 and is top-aligned with the board.
- At 768px and below, the text stacks under the board and the board goes full width.
- The ruler sits directly under the board, as wide as it is. Each tick is one deploy: black for success, ochre for failed. The red triangle marks the coat on show.
- The ruler responds to arrow keys and drag. Focus on a tick shows its date and title.

### `/year` (the film)

A vertical scroll. The board is pinned on the left. Each chapter scrolls past on the right and repaints the board.

```
┌──────────────────────────────────────────────────────────────────────┐
│ 2026                    (t-year, weight 200, the opening frame)      │
│                                                                      │
│ ╔═══════════════════════════╗   The time-lapse                       │
│ ║ pinned board              ║   412 deploys to tabula.netlify.app    │
│ ║ scrubbed by scroll        ║   On 3 February you started it.        │
│ ║                           ║   ─────────── scroll ───────────       │
│ ╚═══════════════════════════╝   The redesigns                        │
│  ruler (shared)                 Three coats changed the most.        │
│                                 [ before | after ] per moment, AI    │
│                                 line marked "Written by AI"          │
│                                 What you shipped / The hard ones /   │
│                                 Your team / Among everyone /         │
│                                 Your record                          │
└──────────────────────────────────────────────────────────────────────┘
```

- Chapters really are a sequence (they're months of a year and steps of a film), so they may carry their order. Use the chapter title, not "01 / 02".
- Figures sit on a baseline with their unit in `t-body` (412 deploys). Never a big number with a tiny label above it.
- "Among everyone" shows the percentile *and* n ("ahead of 71% of 143 builders"). When n < 20 it shows a plain standing instead ("more than 2 of the 3 other builders so far").
- Under 768px the board un-pins and sits at the top of each chapter at full width.

## Brand

- **Mark:** earlier versions stacked behind the current one, with the reel's red playback bar on the front frame. It means every version, played back. Drawn on a 32-unit grid on a stage tile (`#101211`, radius 7), so it reads on both the light and the dark pages. The source is `public/favicon.svg`; `src/components/BrandMark.tsx` is the same drawing inline.
- **Wordmark:** "Annales" in Newsreader italic, 1.375rem, set beside the 32px mark in the masthead. It is the same face as the reel titles.
- **Icon set:** run `node scripts/make-brand.mjs` to rasterise `favicon.svg` into `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` and `icon-maskable-512.png`, and to write `site.webmanifest` and the 1200x630 social card `og.png`.
- No play triangle: a red frame with a white triangle reads as another company's logo.

## Images

The only images are real Netlify deploys: on the home reel, public open-source sites' 2026 production deploys photographed at their permanent addresses (`scripts/bake-public-year.mjs`), or the visitor's own screenshots once signed in; in the film, the visitor's own. No stock, decorative or generated imagery.

## Components

- **Board:** `aspect-ratio: 16/10` (screenshots are 960×600). It's a stack of `<img>` coats: the current one at opacity 1, the previous four at 0.14 / 0.10 / 0.07 / 0.04. It has the plaster rim shadow and a 2px radius. Images use `alt` with the deploy date and title.
- **Film acts (/year):** the film plays on the dark stage. Each act opens with a sentence built from the visitor's numbers, set as `act-line` (Newsreader italic, clamp 2–3.6rem, max 22ch). Acts: tunnel (adapted from 21st.dev Perspective Tunnel Hero, driven by ScrollTrigger), first frame, reel (Year carousel), the year in days (twelve month calendars: one neutral ramp for deploy count in four quartile steps, a minium dot for a failed build, a minium outline for the longest run, hover tooltip, an sr-only table; a year that fits in one or two adjacent months is drawn close-up instead, with dates and each day's deploy count), redesigns, what you shipped, the hard ones, team, cohort, the ending (one site's first and latest frames), record. The opening date is the year's first deploy, photographed or not.
- **Ruler (retired from the film; the record page keeps the board):** an SVG. Ticks are 1px wide and 14px tall (failed ones 20px, ochre). The month axis uses `t-cap` in `cinis`. The playhead is a 7px minium triangle under the tick.
- **Year carousel (home):** adapted from "3D Curved Carousel" on 21st.dev. One WebGL canvas on the dark stage (#101211, ink #F1EFE9); the centre deploy screenshot reads flat and the outer ones bend through a lens. Drag, arrows or buttons; autoplays one deploy every 2.4s with a Pause button, holds on the last, never autoplays under reduced motion. Caption: date and context, the deploy title in Newsreader italic, a minium progress bar.
- **Compare:** one board, two coats. The version before is clipped over the version after, and a 2px calx line with a 40px minium handle wipes between them. Drag anywhere on the board, or focus the handle (`role="slider"`) and use the arrows (1), Shift or Page keys (10), Home or End. The slider role sits on the handle so both screenshots keep their alt text. Small calx tags name each side with its date. The interaction model is adapted from DiceUI’s Compare Slider on 21st.dev.
- **Primary button:** minium fill, calx text, weight 600, 3px radius, 48px tall, 20px padding. Hover darkens to `#921B14`. Focus is a 3px minium ring offset 3px. The label says exactly what happens ("Sign in with Netlify"), with no arrow.
- **Text link:** ink, `cinis` underline offset 3px, thickness 1px; on hover the underline turns minium and thickens to 2px.
- **AI marker:** any sentence a model wrote ends with a small "Written by AI" in `t-cap` `cinis`, linked to `/how#ai`.
- **Empty and unknown:** an em dash in `cinis`, with a reason as a title or caption ("No production deploys in 2026 on this site").

## Motion

- **One orchestrated moment per screen.** On `/` it's the board painting itself coat by coat (about 1 coat per 280ms, holding 1.2s on detected redesigns). On `/year` it's the scroll scrubbing the board.
- Each new coat fades from 0 to 1 over 420ms with `power2.out`. Older coats step down in opacity at the same time. Use opacity only, with no slide or scale, because whitewash doesn't move.
- No entrance animations on text blocks. No hover animations except the button's colour and the link's underline.
- GSAP + ScrollTrigger for scenes, Lenis for scroll, synced through `gsap.ticker`.
- **`prefers-reduced-motion`:** no Lenis, no autoplay. The board shows one coat with Previous/Next buttons and the ruler; scroll chapters just stack.

## Voice

- The chronicle voice: past tense, second person, plain, dated. *On 14 March you rebuilt the home page.* *The build failed eleven times in a row before it shipped on 2 May.*
- No hype, no exclamation marks, no "unwrapped", "journey" or "superpower".
- Errors say what happened and what to do. *Netlify didn't accept the sign-in. Sign in again.*

## What this deliberately avoids

- Cream + serif display + terracotta: the page is cool lime white, headings are sans, and the one pigment is a true minium red used only for actions and "now", never a muted clay.
- Black page + acid accent.
- Broadsheet hairlines and newspaper columns: the structure comes from the board and its rim, not from rules.
- Card grids, eyebrows, mono labels, middle-dot meta strings, arrows on links.
- A city or any 3D metaphor (Git City owns that).
