let snapshot = { status: 'checking', checking: false }
const listeners = new Set()
let pending
let controller
let epoch = 0
let stopMonitoring

export function getConnectionSnapshot() { return snapshot }

export function isOffline() {
  // A successful real request takes precedence over the browser's heuristic.
  return snapshot.status !== 'online' && typeof navigator !== 'undefined' && navigator.onLine === false
}

function publish(changes) {
  snapshot = { ...snapshot, ...changes }
  listeners.forEach((listener) => listener())
}

export function checkConnection() {
  if (pending) return pending
  const current = ++epoch
  const previousStatus = snapshot.status
  const requestController = new AbortController()
  controller = requestController
  const signal = requestController.signal
  const timeout = setTimeout(() => requestController.abort(), 5000)
  publish({ checking: true })
  pending = Promise.resolve().then(async () => {
    let online = false
    try {
      const url = new URL('/connection-check.json', window.location.origin)
      url.searchParams.set('t', String(Date.now()))
      const response = await fetch(url, { cache: 'no-store', credentials: 'omit', signal })
      const body = response.ok && await response.json()
      online = body?.app === 'endterm-project' && body?.status === 'ok'
    } catch { /* A timeout, captive portal, server error or network failure is offline. */ }
    finally { clearTimeout(timeout) }
    if (current !== epoch) return false
    pending = null
    publish({ status: online ? 'online' : 'offline', checking: false })
    if (online && previousStatus === 'offline') window.dispatchEvent(new Event('endterm-project:reconnected'))
    return online
  })
  return pending
}

function startMonitoring() {
  const check = () => { checkConnection() }
  const visible = () => { if (document.visibilityState === 'visible') check() }
  const offline = () => {
    epoch++
    controller?.abort()
    pending = null
    publish({ status: 'offline', checking: false })
  }
  window.addEventListener('online', check)
  window.addEventListener('offline', offline)
  window.addEventListener('focus', visible)
  document.addEventListener('visibilitychange', visible)
  const interval = setInterval(visible, 30000)
  check()
  return () => {
    clearInterval(interval)
    window.removeEventListener('online', check)
    window.removeEventListener('offline', offline)
    window.removeEventListener('focus', visible)
    document.removeEventListener('visibilitychange', visible)
    epoch++
    controller?.abort()
    pending = null
  }
}

export function subscribeToConnection(listener) {
  listeners.add(listener)
  if (listeners.size === 1) stopMonitoring = startMonitoring()
  return () => {
    listeners.delete(listener)
    if (!listeners.size) stopMonitoring?.()
  }
}
