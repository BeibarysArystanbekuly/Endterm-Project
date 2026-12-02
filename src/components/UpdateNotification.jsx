import { useSyncExternalStore } from 'react'
import { activateUpdate, getUpdateSnapshot, subscribeToUpdates } from '../services/pwa.js'

export default function UpdateNotification() {
  const { waiting, updating, error } = useSyncExternalStore(subscribeToUpdates, getUpdateSnapshot)
  if (!waiting) return null

  return (
    <aside className="update-notification" aria-label="Application update">
      <div role="status" aria-live="polite">
        <strong>A new version of Endterm Project is available.</strong>
        <p>{error || 'Save any unfinished edits before updating. Open Endterm Project tabs will reload.'}</p>
      </div>
      <button className="primary" type="button" onClick={activateUpdate} disabled={updating}>
        {updating ? 'Updating…' : 'Update now'}
      </button>
    </aside>
  )
}
