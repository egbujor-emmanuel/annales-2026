import type { ReactNode } from 'react'
import { Link } from '../router'
import { BrandMark } from './BrandMark'

interface MastheadProps {
  children?: ReactNode
  /** "dark" for pages that open on the dark stage. */
  tone?: 'light' | 'dark'
}

export function Masthead({ children, tone = 'light' }: MastheadProps) {
  const link = tone === 'dark' ? 'link-dark' : 'link'
  return (
    <header className="mx-auto flex max-w-[1280px] items-center justify-between gap-6 px-4 pt-6 sm:px-8">
      <Link href="/" className="brand">
        <BrandMark />
        <span className="brand-word">Annales</span>
      </Link>
      <nav aria-label="Main" className="flex items-center gap-4 text-cap sm:gap-6">
        {children}
        <Link href="/how" className={link}>
          How it works
        </Link>
        <Link href="/judges" className={link}>
          Judges
        </Link>
      </nav>
    </header>
  )
}
