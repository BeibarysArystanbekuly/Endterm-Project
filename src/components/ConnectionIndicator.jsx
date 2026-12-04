import { Link } from 'react-router'
import useConnection from '../hooks/useConnection.js'
import { checkConnection } from '../services/connection.js'

export default function ConnectionIndicator() {
  const { status, checking } = useConnection()
  if (status !== 'offline') return null
  return (
    <div className={`connection-indicator is-${status}`}>
      <p role="status" aria-live="polite">
        <strong>{status === 'online' ? 'Online' : status === 'offline' ? 'Offline' : 'Checking connection…'}</strong>
        {status === 'offline' && ' — BasketWise is unreachable. Saved products are available.'}
      </p>
      {status === 'offline' && <div className="connection-actions">
        <button type="button" onClick={checkConnection} disabled={checking}>{checking ? 'Checking…' : 'Retry Connection'}</button>
        <Link to="/offline">Offline help</Link>
      </div>}
    </div>
  )
}
