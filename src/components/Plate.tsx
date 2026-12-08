import type { ReactNode } from 'react'

export interface PlateSource {
  /** Smallest first. Each file lives in /public/images. */
  files: ReadonlyArray<{ src: string; width: number }>
  width: number
  height: number
  alt: string
  credit: { kind: 'Photo' | 'Painting'; author: string; licence: string; licenceUrl?: string; fileUrl: string }
}

interface PlateProps {
  source: PlateSource
  sizes: string
  caption: ReactNode
  className?: string
}

/** A credited photograph. Real images only; the credit line is required by the licences. */
export function Plate({ source, sizes, caption, className = '' }: PlateProps) {
  const largest = source.files[source.files.length - 1]
  const { credit } = source
  return (
    <figure className={className}>
      <img
        className="plate"
        src={largest.src}
        srcSet={source.files.map((f) => `${f.src} ${f.width}w`).join(', ')}
        sizes={sizes}
        width={source.width}
        height={source.height}
        alt={source.alt}
        loading="lazy"
        decoding="async"
      />
      <figcaption className="measure mt-3 text-cap text-cinis">
        {caption}{' '}
        <span>
          {credit.kind}:{' '}
          <a className="link" href={credit.fileUrl} rel="noopener noreferrer" target="_blank">
            {credit.author}
          </a>
          ,{' '}
          {credit.licenceUrl ? (
            <a className="link" href={credit.licenceUrl} rel="noopener noreferrer license" target="_blank">
              {credit.licence}
            </a>
          ) : (
            credit.licence
          )}
          .
        </span>
      </figcaption>
    </figure>
  )
}

export const POLYBIUS: PlateSource = {
  files: [
    { src: '/images/polybius-notices-640.webp', width: 640 },
    { src: '/images/polybius-notices-1196.webp', width: 1196 },
  ],
  width: 1196,
  height: 426,
  alt: 'A plastered wall in Pompeii with election notices painted in red capitals, older letters showing through newer ones.',
  credit: {
    kind: 'Photo',
    author: 'Amadalvarez',
    licence: 'CC BY 3.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/3.0/',
    fileUrl: 'https://commons.wikimedia.org/wiki/File:Pompeia-ViaAbundancia-propagandaElectoral-5445.jpg',
  },
}

export const ASELLINA: PlateSource = {
  files: [
    { src: '/images/asellina-notice-480.webp', width: 480 },
    { src: '/images/asellina-notice-720.webp', width: 720 },
  ],
  width: 720,
  height: 720,
  alt: 'A fragment of white plaster in Pompeii with an election notice painted in red letters.',
  credit: {
    kind: 'Photo',
    author: 'Marco Ebreo',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    fileUrl: 'https://commons.wikimedia.org/wiki/File:Propaganda_Pompei.jpg',
  },
}

export const FACADE: PlateSource = {
  files: [
    { src: '/images/abbondanza-facade-480.webp', width: 480 },
    { src: '/images/abbondanza-facade-960.webp', width: 960 },
  ],
  width: 960,
  height: 612,
  alt: 'A painting of a Pompeii street front under a tiled awning, its whitewashed wall covered in painted notices of different sizes.',
  credit: {
    kind: 'Painting',
    author: 'unknown painter, 1920s to 1940s',
    licence: 'public domain',
    fileUrl: 'https://commons.wikimedia.org/wiki/File:Pompei,_iscrizioni_in_Via_dell%27Abbondanza_(dipinto).jpg',
  },
}
