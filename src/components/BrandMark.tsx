interface BrandMarkProps {
  size?: number
  className?: string
}

/** The Annales mark: earlier versions stacked behind the current one, with the reel's playback bar. Same drawing as public/favicon.svg. */
export function BrandMark({ size = 32, className }: BrandMarkProps) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className={className} aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="7" fill="#101211" />
      <rect x="4.75" y="4.75" width="15.5" height="10.5" rx="2" fill="none" stroke="#f1efe9" strokeOpacity=".3" strokeWidth="1.5" />
      <rect x="7.75" y="8.75" width="16.5" height="11.5" rx="2" fill="none" stroke="#f1efe9" strokeOpacity=".6" strokeWidth="1.5" />
      <rect x="11" y="13" width="17" height="14" rx="2.5" fill="#f1efe9" />
      <rect x="13.5" y="16" width="9" height="2.2" rx=".6" fill="#101211" />
      <rect x="13.5" y="19.4" width="6" height="1.4" rx=".5" fill="#101211" fillOpacity=".45" />
      <rect x="13.5" y="23.2" width="12" height="1.6" rx=".8" fill="#101211" fillOpacity=".18" />
      <rect x="13.5" y="23.2" width="7" height="1.6" rx=".8" fill="#b8231a" />
    </svg>
  )
}
