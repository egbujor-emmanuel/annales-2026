import { useMemo, useState } from 'react'
import { Masthead } from '../components/Masthead'
import { YearCarousel, type YearSlide } from '../components/YearCarousel'
import { useReel, type OwnLoad } from '../hooks/useReel'
import { beginSignIn } from '../lib/auth'
import { cleanTitle, dayMonth, plural } from '../lib/chronicle'
import { commitHeadline, type OwnFrame, type PublicFrame } from '../lib/reel'
import { Link } from '../router'

const OFFSET = -new Date().getTimezoneOffset()
// Shorter on phones, so the sign-in button is on the first screen with the reel (see .home-stage in index.css).
const STAGE_HEIGHT = 'var(--home-stage-h)'
const YEAR = new Date().getFullYear()

export function SignInButton({ label = 'Sign in with Netlify' }: { label?: string }) {
  const [blocked, setBlocked] = useState(false)
  const start = (): void => {
    const url = beginSignIn(window.location.origin, window.sessionStorage)
    if (url) window.location.assign(url)
    else setBlocked(true)
  }
  return (
    <div>
      <button type="button" className="btn-primary" onClick={start}>
        {label}
      </button>
      {blocked && (
        <p role="alert" className="mt-3 text-cap">
          Sign-in only works on the live site, because Netlify accepts one registered address. Open Annales at annales-app.netlify.app.
        </p>
      )}
    </div>
  )
}

function publicSlide(f: PublicFrame): YearSlide {
  const when = dayMonth(f.createdAt, OFFSET)
  const title = cleanTitle(commitHeadline(f.title)) ?? 'A production deploy with no commit title'
  return {
    id: f.deployId,
    image: f.image,
    alt: `${f.site} as it was deployed on ${when}, after “${title}”.`,
    kicker: `${when}, ${f.site}`,
    title,
    caption: f.since
      ? `One of ${plural(f.productionDeploys, 'production deploy')} Netlify still keeps for ${f.site} this year, from ${dayMonth(`${f.since}T12:00:00Z`, 0)} on.`
      : `One of ${plural(f.productionDeploys, 'production deploy')} Netlify still keeps for ${f.site} this year.`,
    href: f.permalink,
  }
}

function ownSlide(f: OwnFrame): YearSlide {
  const when = dayMonth(f.createdAt, OFFSET)
  const title = cleanTitle(commitHeadline(f.title)) ?? 'Untitled deploy'
  const kind = f.context === 'production' ? 'Production deploy' : 'Preview deploy'
  return {
    id: f.id,
    image: f.image,
    alt: `${f.siteName} on ${when}, after the deploy “${title}”.`,
    kicker: `${when}, ${f.siteName}`,
    title,
    caption: `${kind}. The screenshot is the one Netlify took right after it.`,
    href: f.permalink ?? undefined,
  }
}

function ownNote(own: OwnLoad): string | null {
  if (own.status === 'reading') return 'Reading your sites from Netlify. Your own frames replace this reel when they are ready.'
  if (own.status === 'empty') return 'Netlify has no screenshots of your deploys this year yet, so this is the public reel.'
  if (own.status === 'failed') return 'Your own deploys didn’t load, so this is the public reel. Your whole year is still one click away.'
  return null
}

export function Home() {
  const { publicYear, own, showOwn } = useReel(YEAR)
  const signedIn = own.status !== 'signed_out'
  const publicFrames = useMemo(() => (publicYear.status === 'ready' ? publicYear.data.frames : []), [publicYear])
  const slides = useMemo(() => (showOwn && own.status === 'ready' ? own.frames.map(ownSlide) : publicFrames.map(publicSlide)), [showOwn, own, publicFrames])
  const sites = new Set(publicFrames.map((f) => f.site)).size
  const readOn = publicYear.status === 'ready' ? dayMonth(publicYear.data.readAt, OFFSET) : null
  const note = ownNote(own)

  return (
    <div className="min-h-dvh bg-stage text-stage-ink">
      <Masthead tone="dark" />
      <main>
        <section aria-label={showOwn ? `Your ${YEAR} on Netlify` : `${YEAR} on Netlify`} className="home-stage mt-4">
          {slides.length > 0 ? (
            <YearCarousel
              key={showOwn ? 'own' : 'public'}
              slides={slides}
              name={showOwn ? `Your own deploys in ${YEAR}, oldest first` : `Production deploys of ${sites} public sites on Netlify in ${YEAR}, oldest first`}
              label={showOwn ? `Your ${YEAR}, as Netlify kept it` : `${YEAR} on Netlify, from public deploy histories`}
              style={{ height: STAGE_HEIGHT }}
            />
          ) : (
            <div className="grid place-items-center text-cap opacity-75" style={{ height: STAGE_HEIGHT }}>
              {publicYear.status === 'failed'
                ? signedIn
                  ? 'The public reel didn’t load. Your own year is one click away.'
                  : 'The public reel didn’t load. Sign in to see your own year.'
                : 'Reading the year from Netlify…'}
            </div>
          )}
        </section>

        <section className="mx-auto grid max-w-[1280px] grid-cols-1 gap-x-6 gap-y-5 px-4 pb-24 pt-6 sm:px-8 md:grid-cols-12 md:gap-y-6 md:pt-10">
          <h1 className="text-[1.75rem] leading-[1.15] font-semibold tracking-[-0.01em] text-balance md:col-span-6 md:text-h2">
            Every Netlify deploy is a dated, photographed version of your site. Annales plays your year back from them.
          </h1>
          <div className="flex flex-col md:col-span-5 md:col-start-8 md:block">
            {signedIn ? (
              <>
                <p className="measure order-2 mt-6 opacity-85 md:order-none md:mt-0">
                  The full film reads up to 24 of your most recently active sites in {YEAR}: the days they were redesigned, the builds that fought back, and
                  where your year sits among other builders.
                </p>
                <div className="order-1 md:order-none md:mt-6">
                  <Link href="/year" className="btn-primary">
                    Play your year
                  </Link>
                </div>
              </>
            ) : (
              <>
                <p className="measure order-2 mt-6 opacity-85 md:order-none md:mt-0">
                  Sign in and this reel becomes your own sites, deploy by deploy, as far back as Netlify keeps them. Annales finds the days they were
                  redesigned, the builds that fought back, and where your year sits among other builders.
                </p>
                <div className="order-1 md:order-none md:mt-6">
                  <SignInButton />
                  <p className="mt-3 text-cap opacity-80">
                    Your Netlify token stays in this browser tab.{' '}
                    <Link href="/how#privacy" className="link-dark">
                      What Annales reads
                    </Link>
                  </p>
                </div>
              </>
            )}
          </div>
          <p className="text-cap opacity-70 md:col-span-12" aria-live="polite">
            {showOwn
              ? 'Every frame is one of your own deploys this year, from your most recently updated sites, with the screenshot Netlify took after it.'
              : (note ?? '') +
                (publicYear.status === 'ready'
                  ? `${note ? ' ' : ''}Every frame is a real production deploy of a public open-source site, opened at its own Netlify deploy address. The counts come from Netlify’s public deploy history, read on ${readOn}.`
                  : '')}
          </p>
        </section>
      </main>
    </div>
  )
}
