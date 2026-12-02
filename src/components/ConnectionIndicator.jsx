import { Link } from 'react-router'
import useConnection from '../hooks/useConnection.js'
import { checkConnection } from '../services/connection.js'

export default function ConnectionIndicator() {
  const { status, checking } = useConnection()
  return (
    <div className={`connection-indicator is-${status}`}>
      <p role="status" aria-live="polite">
        <strong>{status === 'online' ? 'Online' : status === 'offline' ? 'Offline' : 'Checking connection…'}</strong>
        {status === 'offline' && ' — Endterm Project is unreachable. Saved pages and cached data are still available.'}
      </p>
      {status === 'offline' && <div className="connection-actions">
        <button type="button" onClick={checkConnection} disabled={checking}>{checking ? 'Checking…' : 'Retry Connection'}</button>
        <Link to="/offline">Offline help</Link>
      </div>}
    </div>
  )
}
