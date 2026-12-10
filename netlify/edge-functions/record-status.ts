// Record pages are the app shell either way; this only sets the HTTP status, so an unknown /r/<id> answers 404
// like any other missing page. If the check itself fails, the page is served as usual rather than hidden.
const ID = /^[A-Za-z0-9]{10}$/

export default async (req: Request, context: { next: () => Promise<Response> }): Promise<Response> => {
  const page = await context.next()
  const id = new URL(req.url).pathname.split('/')[2] ?? ''
  let missing = !ID.test(id)
  if (!missing) {
    try {
      const check = await fetch(new URL(`/api/share/${id}`, req.url), { method: 'HEAD' })
      missing = check.status === 404
    } catch {
      missing = false
    }
  }
  return missing ? new Response(page.body, { status: 404, headers: page.headers }) : page
}

export const config = { path: '/r/*' }
