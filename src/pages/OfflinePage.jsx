import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { checkConnection } from '../services/connection.js'

export default function OfflinePage({ navigationFailed = false, onRetry }) {
  const [checking, setChecking] = useState(false)
  const [message, setMessage] = useState('')
  const location = useLocation()
  const navigate = useNavigate()

  async function retry() {
    setChecking(true)
    setMessage('Checking the connection to BasketWise…')
    const online = await checkConnection()
    setChecking(false)
    if (!online) {
      setMessage('Still unable to reach BasketWise. You can keep using saved pages and try again shortly.')
      return
    }
    if (onRetry) onRetry()
    else if (navigationFailed) window.location.reload()
    else {
      const target = new URLSearchParams(location.search).get('returnTo')
      navigate(target?.startsWith('/') && !target.startsWith('//') && !target.startsWith('/offline') ? target : '/', { replace: true })
    }
  }

  return (
    <section className="offline-page panel" aria-labelledby="offline-title">
      <div className="offline-symbol" aria-hidden="true">↯</div>
      <p className="eyebrow">Your workspace, on pause</p>
      <h1 id="offline-title">{navigationFailed ? 'This page couldn’t load.' : 'You’re offline.'}</h1>
      <p>We can’t reach the page or data you requested. It may not be saved on this device yet.</p>
      <p>Your saved pages and the public product catalog remain available while offline. Signing in, private shopping records, and the dashboard need a connection.</p>
      <div className="form-actions">
        <button type="button" className="primary" onClick={retry} disabled={checking}>{checking ? 'Checking…' : 'Retry Connection'}</button>
        <Link className="button" to="/products">Open saved products</Link>
      </div>
      <p className="offline-feedback" role="status" aria-live="polite">{message}</p>
    </section>
  )
}
