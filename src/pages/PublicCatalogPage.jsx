import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import CachedDataNotice from '../components/CachedDataNotice.jsx'
import LoadingState from '../components/LoadingState.jsx'
import { getPublicCatalog, getPublicCatalogItem } from '../services/publicCatalog.js'
import OfflinePage from './OfflinePage.jsx'

export default function PublicCatalogPage() {
  const { id } = useParams()
  const [attempt, setAttempt] = useState(0)
  const [request, setRequest] = useState({ id, status: 'loading' })
  const reload = useCallback(() => setAttempt((value) => value + 1), [])

  useEffect(() => {
    let ignore = false
    const load = id ? getPublicCatalogItem(id) : getPublicCatalog()
    load.then((data) => {
      if (!ignore) setRequest({ id, status: 'ready', data })
    }, (error) => {
      if (!ignore) setRequest({ id, status: error.status === 404 ? 'missing' : 'offline', error })
    })
    return () => { ignore = true }
  }, [id, attempt])

  useEffect(() => {
    window.addEventListener('endterm-project:reconnected', reload)
    // Cache a successful first visit once a newly installed worker takes control.
    navigator.serviceWorker?.addEventListener('controllerchange', reload)
    return () => {
      window.removeEventListener('endterm-project:reconnected', reload)
      navigator.serviceWorker?.removeEventListener('controllerchange', reload)
    }
  }, [reload])

  const status = request.id === id ? request.status : 'loading'
  return <>
    <div className="page-heading">
      <div><p className="eyebrow">Explore a few everyday essentials</p><h1>Public demo catalog</h1>
        <p className="intro">Read-only sample content, separate from your personal collection. Open an entry online to save it for offline use.</p></div>
      {id ? <Link className="button" to="/catalog">Browse catalog</Link> : <button type="button" onClick={reload}>Refresh catalog</button>}
    </div>
    {status === 'loading' ? <LoadingState>Loading public catalog…</LoadingState> : status === 'offline' ? <OfflinePage onRetry={reload} /> : status === 'missing' ? (
      <section className="panel content-panel"><h2>Catalog item not found</h2><p>This demo entry does not exist.</p><Link className="button" to="/catalog">Browse catalog</Link></section>
    ) : <>
      <CachedDataNotice info={request.data.cacheInfo} />
      {id ? <article className="panel catalog-detail">
        <p className="eyebrow">{request.data.category}</p><h2>{request.data.name}</h2>
        <p>{request.data.description}</p><p>{request.data.details}</p>
        <button type="button" onClick={reload}>Refresh entry</button>
      </article> : <div className="catalog-grid">{request.data.data.map((item) => (
        <Link className="panel catalog-card" to={`/catalog/${item.id}`} key={item.id}>
          <p className="eyebrow">{item.category}</p><h2>{item.name}</h2><p>{item.description}</p><span>View details</span>
        </Link>
      ))}</div>}
    </>}
  </>
}
