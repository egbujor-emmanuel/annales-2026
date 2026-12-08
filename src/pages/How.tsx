import { Masthead } from '../components/Masthead'
import { Link } from '../router'
import { ASELLINA, FACADE, Plate } from '../components/Plate'

export default function How() {
  return (
    <div className="min-h-dvh">
      <Masthead />
      <main className="mx-auto max-w-[1280px] px-4 pb-24 pt-12 sm:px-8">
        <div className="grid grid-cols-1 gap-x-6 gap-y-8 md:grid-cols-12">
          <div className="md:col-span-7">
            <h1 className="text-h2 font-semibold tracking-[-0.01em]">How Annales works</h1>
            <p className="measure mt-8">
              Every Netlify deploy is immutable: it keeps its own address, its build log and a screenshot of how the site looked. Annales reads that
              record for this year and plays it back.
            </p>
          </div>
          <Plate
            source={FACADE}
            sizes="(min-width: 768px) 32vw, 100vw"
            className="md:sticky md:top-8 md:col-span-4 md:col-start-9 md:row-span-2 md:row-start-1 md:self-start"
            caption="A street front on the Via dell’Abbondanza, Pompeii, its wall covered in painted notices, as a painter imagined it in the early twentieth century."
          />
          <div className="measure space-y-6 md:col-span-7">
            <h2 id="privacy" className="pt-6 text-body font-semibold">What Annales reads, and where</h2>
            <p>
              Signing in uses Netlify’s OAuth. Netlify hands the token back in the address fragment, which browsers never send to any server. Annales strips it
              from the address at once and keeps it in this tab’s session storage until you sign out or close the tab.
            </p>
            <p>
              With it, your browser asks api.netlify.com for your teams, your sites and this year’s deploys, pacing itself under Netlify’s rate limit. Annales
              only reads. It never changes anything in your account.
            </p>
            <p>
              Annales’s own functions never receive the token. They refuse any request that carries one, and that rule has its own tests.
            </p>

            <h2 id="redesigns" className="pt-6 text-body font-semibold">Finding the redesigns</h2>
            <p>
              A Web Worker in your browser shrinks each deploy screenshot to 48 by 30 pixels and compares neighbours two ways: how the light and dark blocks
              moved, and how the overall tones shifted. The bottom strip is ignored, because Netlify’s preview toolbar sits there. The biggest jumps, kept
              apart from each other, are the redesigns. This costs nothing and sends nothing anywhere.
            </p>

            <h2 id="ai" className="pt-6 text-body font-semibold">Where AI is used</h2>
            <p>
              Two places, both through Netlify AI Gateway, and only to write words. A small vision model looks at the before and after screenshots of each
              redesign and writes one sentence about what changed. Deploy titles that the built-in rules can’t sort are labelled in one batch. Every number,
              ranking and comparison is computed by code, never by the model.
            </p>
            <p>
              Answers are cached in Netlify Database by a hash of their input, so the same pair of screenshots is never paid for twice. A spend ledger turns AI
              off before it reaches a fixed ceiling; when that happens Annales says so and keeps working without it.
            </p>

            <h2 id="cohort" className="pt-6 text-body font-semibold">The cohort</h2>
            <p>
              If you choose to compare, your browser sends eight counts: deploys, production deploys, failed builds, days with a deploy, longest run of days,
              night deploys, sites and redesigns. They’re stored in Netlify Database under a hash of your account ids, salted again on the server, so the row
              can’t be traced back to you. Percentiles appear once 20 builders have joined.
            </p>

            <h2 id="records" className="pt-6 text-body font-semibold">Record pages</h2>
            <p>
              Publishing a record stores only what the page shows: the site name, the totals, up to 24 screenshot addresses and the redesign sentences. The
              server checks the shape strictly and refuses anything else.
            </p>

            <h2 id="name" className="pt-6 text-body font-semibold">Where the name comes from</h2>
            <p>
              Annales is Latin for the record of a year. Each year Rome’s chief priest, the pontifex maximus, wrote its events on a whitened board, the
              tabula dealbata, and set it outside his house for anyone to read. Those boards became the city’s annals.
            </p>
            <p>
              Pompeii shows what such walls looked like: notices painted in red over whitewash, whitened again and painted over, with old letters still
              showing through. The board in Annales works the same way. Each deploy is a new coat, and the ones underneath stay faintly visible.
            </p>
            <Plate
              source={ASELLINA}
              sizes="(min-width: 640px) 360px, 100vw"
              className="max-w-[360px]"
              caption="“Asellina’s girls, Zmyrina among them, ask you to elect Gaius Lollius Fuscus.” A notice outside Asellina’s tavern, Pompeii."
            />
            <p>
              <Link href="/" className="link">See the board</Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  )
}
