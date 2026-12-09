import { z } from 'zod'

/**
 * What the model is allowed to say about two screenshots. It picks from fixed choices; deterministic code writes
 * the sentence. A free sentence kept drifting: it named search bars that were really inside an embedded screenshot,
 * or fell back to "small changes" under a pixel-confirmed redesign. Fixed choices can't name a widget at all.
 */
export const SCHEMES = ['light', 'dark', 'colourful'] as const
export const LAYOUTS = ['one-column page', 'two-column page', 'grid of cards', 'page led by one large image', 'nearly empty page'] as const
export const CHANGES = [
  'header and navigation',
  'main image',
  'headline and text',
  'sections added',
  'sections removed',
  'accent colours',
  'details only',
] as const

const viewSchema = z.object({ scheme: z.enum(SCHEMES), layout: z.enum(LAYOUTS) })
export const explainSchema = z.object({ before: viewSchema, after: viewSchema, mostChanged: z.enum(CHANGES) })
export type ExplainAnswer = z.infer<typeof explainSchema>
type View = ExplainAnswer['before']

export const EXPLAIN_INSTRUCTIONS = [
  'You compare two screenshots of the same website, before and after. A pixel comparison has already found that they differ.',
  'A page may show pictures of other websites (screenshots, previews, galleries, carousels). Treat each such picture as one image: it counts toward the layout (a large one can lead the page), but ignore everything inside it.',
  "For each screenshot, choose the colour scheme of the page's own background and the layout that fits it best.",
  'Then choose what changed most in the page itself. Choose "details only" if you cannot see a clear change. Ignore any thin toolbar at the bottom edge.',
].join(' ')

const WITH: Record<(typeof CHANGES)[number], string> = {
  'header and navigation': 'with a new header and navigation',
  'main image': 'with a new main image',
  'headline and text': 'with new headlines and text',
  'sections added': 'with new sections added',
  'sections removed': 'with some sections taken out',
  'accent colours': 'in new accent colours',
  'details only': 'with its details changed',
}

const look = (v: View): string => `${v.scheme} ${v.layout}`

/** The sentence shown under a redesign and at the ending, written from the model's choices and nothing else. */
export function explainLine(a: Readonly<ExplainAnswer>): string {
  const { before, after } = a
  const sameScheme = before.scheme === after.scheme
  const sameLayout = before.layout === after.layout
  if (!sameScheme && !sameLayout) return `It went from a ${look(before)} to a ${look(after)}.`
  if (!sameScheme) return `The ${before.layout} stayed, but it went from ${before.scheme} to ${after.scheme}.`
  if (!sameLayout) return `It stayed ${before.scheme} but went from a ${before.layout} to a ${after.layout}.`
  return `The same ${look(before)}, ${WITH[a.mostChanged]}.`
}
