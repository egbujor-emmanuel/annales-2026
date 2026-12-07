import { Link } from '../router'

export function Masthead({ children }: { children?: React.ReactNode }) {
  return (
    <header className="mx-auto flex max-w-[1280px] items-center justify-between gap-6 px-4 pt-6 sm:px-8">
      <Link href="/" className="text-[1.125rem] font-semibold tracking-[-0.01em]">
        Annales
      </Link>
      <nav aria-label="Main" className="flex items-center gap-6 text-cap">
        {children}
        <Link href="/how" className="link">
          How it works
        </Link>
        <Link href="/judges" className="link">
          Judges
        </Link>
      </nav>
    </header>
  )
}
