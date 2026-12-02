let snapshot = { waiting: null, updating: false, error: '' }
const listeners = new Set()
let started = false
let activationTimer

function publish(changes) {
  snapshot = { ...snapshot, ...changes }
  listeners.forEach((listener) => listener())
}

export function subscribeToUpdates(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getUpdateSnapshot() {
  return snapshot
}

export function activateUpdate() {
  if (!snapshot.waiting || snapshot.updating) return
  publish({ updating: true, error: '' })
  snapshot.waiting.postMessage({ type: 'SKIP_WAITING' })
  clearTimeout(activationTimer)
  activationTimer = setTimeout(() => {
    publish({ updating: false, error: 'The update is taking longer than expected. Please try again.' })
  }, 15000)
}

export async function registerServiceWorker() {
  if (started || !import.meta.env.PROD || !('serviceWorker' in navigator)) return
  started = true
  const workers = navigator.serviceWorker
  let controlled = Boolean(workers.controller)
  let reloading = false
  workers.addEventListener('controllerchange', () => {
    clearTimeout(activationTimer)
    if (controlled && !reloading) {
      reloading = true
      window.location.reload()
    }
    controlled = true
  })

  try {
    const registration = await workers.register('/sw.js', { scope: '/', updateViaCache: 'none' })
    const showWaiting = () => {
      if (registration.waiting && workers.controller) {
        publish({ waiting: registration.waiting, updating: false, error: '' })
      }
    }
    const observeInstalling = () => {
      const installing = registration.installing
      if (!installing) return
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed') showWaiting()
      })
    }
    registration.addEventListener('updatefound', observeInstalling)
    observeInstalling()
    showWaiting()
    // Long-running installed apps check again when brought to the foreground.
    const checkForUpdate = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        registration.update().catch(() => { /* Keep the current version offline. */ })
      }
    }
    document.addEventListener('visibilitychange', checkForUpdate)
    window.addEventListener('focus', checkForUpdate)
    window.addEventListener('online', checkForUpdate)
    setInterval(checkForUpdate, 60 * 60 * 1000)
  } catch (error) {
    // Registration failure must not prevent normal online use.
    console.warn('Endterm Project offline support could not start:', error)
    started = false
  }
}
