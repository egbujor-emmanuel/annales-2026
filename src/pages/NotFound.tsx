import { Masthead } from '../components/Masthead'
import { Link } from '../router'

export default function NotFound() {
  return (
    <div className="min-h-dvh">
      <Masthead />
      <main className="mx-auto max-w-[1280px] px-4 pt-16 sm:px-8">
        <h1 className="entry">Nothing was ever deployed at this address.</h1>
        <p className="mt-6">
          <Link href="/" className="link">
            Go to the start
          </Link>
        </p>
      </main>
    </div>
  )
}
