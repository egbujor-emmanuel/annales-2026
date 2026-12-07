import { lazy, Suspense } from 'react'
import { Home } from './pages/Home'
import { usePath } from './router'

const Year = lazy(() => import('./pages/Year'))
const Judges = lazy(() => import('./pages/Judges'))
const How = lazy(() => import('./pages/How'))
const Record = lazy(() => import('./pages/Record'))
const NotFound = lazy(() => import('./pages/NotFound'))

export default function App() {
  const path = usePath()
  const record = path.match(/^\/r\/([A-Za-z0-9]{10})\/?$/)
  let page
  if (path === '/') page = <Home />
  else if (path === '/year') page = <Year />
  else if (path === '/judges') page = <Judges />
  else if (path === '/how') page = <How />
  else if (record) page = <Record id={record[1]} />
  else page = <NotFound />
  return <Suspense fallback={<div className="min-h-dvh" />}>{page}</Suspense>
}
