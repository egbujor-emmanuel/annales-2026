import { Masthead } from '../components/Masthead'
import { Link } from '../router'
import { SignInButton } from './Home'

const STEPS: [string, string][] = [
  [
    '0:00',
    'Open the start page. The reel is already playing real 2026 production deploys of public open-source sites, read from Netlify’s public deploy history.',
  ],
  ['0:30', 'Sign in with your Netlify account. Netlify asks for permission; the token comes back to this browser tab only.'],
  [
    '1:00',
    'Watch your year load site by site, then scroll: a tunnel of your own deploy screenshots, the first version of your year Netlify still keeps, your busiest photographed site version by version, and every day of the year as a calendar.',
  ],
  [
    '2:00',
    'The redesigns: Annales compares up to 160 screenshots of your busiest photographed site, spread across the year, in your browser and stops on the biggest changes. A vision model reads each one’s colours and layout, and code writes the sentence. Open any version: Netlify still serves it.',
  ],
  ['3:00', 'What you shipped and the hard ones: deploy titles sorted by rules and AI, failed builds grouped by cause, the longest losing streak.'],
  ['4:00', 'Add your counts to the cohort and see where your year sits, with n shown. Publish a record page and open it in a private window.'],
]

export default function Judges() {
  return (
    <div className="min-h-dvh">
      <Masthead />
      <main className="mx-auto max-w-[1280px] px-4 pb-24 pt-12 sm:px-8">
        <h1 className="text-h2 font-semibold tracking-[-0.01em]">Judges, start here</h1>
        <p className="measure mt-5 text-cinis">
          Annales works on any Netlify account with deploys this year, including yours. Nothing to install and no test account: your own history is the demo.
        </p>
        <div className="mt-8">
          <SignInButton label="Sign in with your Netlify account" />
        </div>
        <h2 className="mt-16 text-body font-semibold">A five-minute path</h2>
        <ol className="mt-6 max-w-[52rem] space-y-5">
          {STEPS.map(([t, text]) => (
            <li key={t} className="grid grid-cols-[4rem_1fr] gap-4">
              <span className="num text-cinis">{t}</span>
              <span className="measure">{text}</span>
            </li>
          ))}
        </ol>
        <h2 className="mt-16 text-body font-semibold">What’s real</h2>
        <ul className="measure mt-4 list-disc space-y-2 pl-5">
          <li>
            Every number about your year is computed in your browser from your Netlify account. The cohort standing is counted in Netlify Database, and the
            comparison with the public sites uses their public deploy record. Unknown values show as a dash, never a guess.
          </li>
          <li>
            Redesigns are found by a deterministic pixel comparison. The AI only picks each version’s colour scheme and layout, and what changed most, from
            fixed choices; code writes the sentence, and every such sentence is marked.
          </li>
          <li>Percentiles appear only once 20 builders have joined; until then you see how many builders are ahead of you and behind.</li>
          <li>
            The token never reaches our functions; they refuse any request carrying one.{' '}
            <Link href="/how" className="link">
              How it works
            </Link>
          </li>
        </ul>
        <p className="mt-10 text-cap text-cinis">
          No deploys this year? The{' '}
          <Link href="/" className="link">
            start page
          </Link>{' '}
          plays real 2026 deploys of 12 public open-source sites, and any published record page opens for anyone with its link, like{' '}
          <Link href="/r/UdiTWXujBJ" className="link">
            this one from Annales’s own build week
          </Link>{' '}
          (a small year: 4 deploys).
        </p>
      </main>
    </div>
  )
}
