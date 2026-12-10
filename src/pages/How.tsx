import { Masthead } from '../components/Masthead'

export default function How() {
  return (
    <div className="min-h-dvh">
      <Masthead />
      <main className="mx-auto max-w-[1280px] px-4 pb-24 pt-12 sm:px-8">
        <h1 className="text-h2 font-semibold tracking-[-0.01em]">How Annales works</h1>
        <div className="measure mt-8 space-y-6">
          <p>
            Every Netlify deploy is immutable: it keeps its own address, its build log and a screenshot of how the site looked. Annales reads that record for
            this year and plays it back.
          </p>

          <h2 id="privacy" className="pt-6 text-body font-semibold">
            What Annales reads, and where
          </h2>
          <p>
            Signing in uses Netlify’s OAuth. Netlify hands the token back in the address fragment, which browsers never send to any server. Annales strips it
            from the address at once and keeps it in this tab’s session storage until you sign out or close the tab.
          </p>
          <p>
            With it, your browser asks api.netlify.com for your teams, your sites and this year’s deploys, pacing itself under Netlify’s rate limit. Annales
            only reads. It never changes anything in your account.
          </p>
          <p>Annales’s own functions never receive the token. They refuse any request that carries one, and that rule has its own tests.</p>
          <p>
            Netlify deletes old deploys after each site’s retention period. Each site reports its own to the API (this team’s Free sites report 90 days), and
            Netlify keeps the deploy currently published, the most recent successful production deploy and the most recent successful deploy of each branch. So
            the film covers the part of the year Netlify still keeps, and says where that starts. A site created inside that period has lost nothing, so its
            year counts as whole. The comparison with the public sites on the start page counts both sides over the same days, and never reaches back more than
            90 days from when their counts were read, the span Netlify still keeps in full for every one of them.
          </p>

          <h2 id="redesigns" className="pt-6 text-body font-semibold">
            Finding the redesigns
          </h2>
          <p>
            A Web Worker in your browser shrinks each deploy screenshot to 48 by 30 pixels and compares neighbours two ways: how the light and dark blocks
            moved, and how the overall tones shifted. The bottom strip is ignored, because Netlify’s preview toolbar sits there. The biggest jumps, kept apart
            from each other, are the redesigns. This costs nothing and sends nothing anywhere.
          </p>

          <h2 id="ai" className="pt-6 text-body font-semibold">
            Where AI is used
          </h2>
          <p>
            Two places, both through Netlify AI Gateway, and only to write words. A small vision model looks at the before and after screenshots of each
            redesign, and the first and latest versions in the ending. It only picks from fixed choices (each version’s colour scheme and layout, and what
            changed most), so it can’t name anything that isn’t on the page; code turns those choices into the sentence you read, marked Read by AI. Deploy
            titles that the built-in rules can’t sort are labelled too: every distinct one (up to 2,000), in small batches. Each answered title is cached, so
            asking about it again costs nothing. Every number, ranking and comparison is computed by code, never by the model.
          </p>
          <p>
            Answers are cached in Netlify Database by a hash of their input, so a question that was already answered is not paid for again. Failed calls are
            charged to the ledger too, at an estimate. A spend ledger turns AI off before it reaches a fixed ceiling; when that happens Annales says so and
            keeps working without it.
          </p>

          <h2 id="cohort" className="pt-6 text-body font-semibold">
            The cohort
          </h2>
          <p>
            If you choose to compare, your browser sends eight counts: deploys, production deploys, failed builds, days with a deploy, longest run of days,
            night deploys, sites and redesigns. They’re stored in Netlify Database under a hash of your account ids, salted again on the server, so the row
            can’t be traced back to you. Percentiles appear once 20 builders have joined; before that you see a plain standing, such as more than 2 of the 3
            other builders so far.
          </p>

          <h2 id="records" className="pt-6 text-body font-semibold">
            Record pages
          </h2>
          <p>
            Publishing a record stores only what the page shows: the site name, the totals, up to 24 screenshot addresses and the redesign sentences. The server
            checks the shape strictly and refuses anything else.
          </p>
        </div>
      </main>
    </div>
  )
}
