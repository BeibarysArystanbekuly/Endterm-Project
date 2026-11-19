/* Build placeholders are replaced by scripts/build-service-worker.mjs. */
const VERSION = "__BUILD_VERSION__"
const PRECACHE_URLS = ["__PRECACHE_URLS__"]
const CACHE_PREFIX = 'itemspace-shell-'
const CACHE_NAME = CACHE_PREFIX + VERSION
const SHELL_URLS = new Set(PRECACHE_URLS)

self.addEventListener('install', (event) => {
  // addAll rejects the installation if any required file cannot be cached.
  // The existing worker keeps serving its complete version on failure.
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME)
    try {
      await cache.addAll(PRECACHE_URLS.map((url) => new Request(url, { cache: 'reload' })))
    } catch (error) {
      await caches.delete(CACHE_NAME)
      throw error
    }
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys
      .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map((key) => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('message', (event) => {
  // Updates only take over when the user explicitly accepts the notification.
  if (event.data?.type === 'SKIP_WAITING') {
    event.waitUntil(self.skipWaiting())
  }
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  // Leave authentication, third-party traffic and mutations to the network.
  if (request.method !== 'GET' || url.origin !== self.location.origin ||
      url.pathname.startsWith('/__/') || url.pathname.startsWith('/api/')) return

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME)
      // HashRouter resolves routes client-side. Serve the matching version's
      // HTML so an old worker never mixes new HTML with old JS/CSS.
      const shell = await cache.match('/index.html')
      if (shell) return shell
      try {
        const response = await fetch(request)
        if (response.ok) return response
      } catch { /* Use the precached recovery page below. */ }
      return (await cache.match('/offline.html')) || Response.error()
    })())
  } else if (SHELL_URLS.has(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME)
      return (await cache.match(url.pathname)) || fetch(request)
    })())
  }
})
