/* Build placeholders are replaced by scripts/build-service-worker.mjs. */
const VERSION = "__BUILD_VERSION__"
const PRECACHE_URLS = ["__PRECACHE_URLS__"]
const CACHE_PREFIX = 'endterm-project-shell-'
const CACHE_NAME = CACHE_PREFIX + VERSION
const SHELL_URLS = new Set(PRECACHE_URLS)
const RUNTIME_PREFIX = 'endterm-project-runtime-'
const STATIC_CACHE = RUNTIME_PREFIX + 'static-v1'
const PUBLIC_CACHE = RUNTIME_PREFIX + 'public-v1'
const STATIC_POLICY = { maxEntries: 60, maxAge: 30 * 24 * 60 * 60 * 1000 }
const PUBLIC_POLICY = { maxEntries: 50, maxAge: 7 * 24 * 60 * 60 * 1000 }
const SAVED_AT = 'X-Endterm-Project-Cached-At'
let cacheWrites = Promise.resolve()

function publicResponse(response, json = false) {
  const control = response.headers.get('Cache-Control') || ''
  const safeVary = (response.headers.get('Vary') || '').split(',')
    .every((field) => ['', 'accept-encoding', 'origin', 'x-fh-requested-host'].includes(field.trim().toLowerCase()))
  return response.status === 200 && !response.redirected &&
    /\bpublic\b/i.test(control) && !/\b(private|no-store|no-cache)\b/i.test(control) &&
    !response.headers.has('Set-Cookie') && safeVary &&
    (!json || /application\/json/i.test(response.headers.get('Content-Type') || ''))
}

async function prune(cache, policy) {
  const keys = await cache.keys()
  const alive = []
  for (const key of keys) {
    const response = await cache.match(key)
    const savedAt = Number(response?.headers.get(SAVED_AT))
    if (!savedAt || savedAt > Date.now() || Date.now() - savedAt >= policy.maxAge) await cache.delete(key)
    else alive.push(key)
  }
  await Promise.all(alive.slice(0, Math.max(0, alive.length - policy.maxEntries)).map((key) => cache.delete(key)))
}

async function cachedRuntime(name, request, policy) {
  try {
    const cache = await caches.open(name)
    await prune(cache, policy)
    return await cache.match(request)
  } catch { return undefined }
}

function saveRuntime(name, request, response, policy) {
  // Serialize writes so simultaneous downloads cannot evade the entry limit.
  const write = cacheWrites.then(async () => {
    const headers = new Headers(response.headers)
    headers.delete('Content-Encoding')
    headers.delete('Content-Length')
    headers.set(SAVED_AT, String(Date.now()))
    const saved = new Response(await response.arrayBuffer(), { status: response.status, statusText: response.statusText, headers })
    const cache = await caches.open(name)
    await cache.delete(request)
    await cache.put(request, saved)
    await prune(cache, policy)
  }).catch(() => { /* Quota or storage failures must not fail a network request. */ })
  cacheWrites = write
  return write
}

function offlineResponse() {
  return new Response(JSON.stringify({ message: 'Offline. No saved copy is available for this request.' }), {
    status: 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}

async function networkFirst(event) {
  const { request } = event
  let failedResponse
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 5000)
  try {
    const response = await fetch(new Request(request, { cache: 'no-store', signal: controller.signal }))
    if (response.ok) {
      if (publicResponse(response, true)) event.waitUntil(saveRuntime(PUBLIC_CACHE, request, response.clone(), PUBLIC_POLICY))
      else {
        // A formerly public resource can become private or uncacheable.
        try { await (await caches.open(PUBLIC_CACHE)).delete(request) } catch { /* Optional storage. */ }
      }
      return response
    }
    // Do not hide missing records or access errors behind stale public data.
    if (response.status < 500) {
      try { await (await caches.open(PUBLIC_CACHE)).delete(request) } catch { /* Optional storage. */ }
      return response
    }
    failedResponse = response
  } catch { /* Offline, timeout, or transport failure: try a saved public copy. */ }
  finally { clearTimeout(timeout) }
  const cached = await cachedRuntime(PUBLIC_CACHE, request, PUBLIC_POLICY)
  if (cached) {
    const headers = new Headers(cached.headers)
    headers.set('X-Endterm-Project-Data-Source', 'cache')
    return new Response(await cached.arrayBuffer(), { status: cached.status, headers })
  }
  return failedResponse || offlineResponse()
}

async function cacheFirst(event) {
  const cached = await cachedRuntime(STATIC_CACHE, event.request, STATIC_POLICY)
  if (cached) return cached
  try {
    const response = await fetch(event.request)
    if (publicResponse(response)) event.waitUntil(saveRuntime(STATIC_CACHE, event.request, response.clone(), STATIC_POLICY))
    return response
  } catch { return new Response('', { status: 503, headers: { 'Cache-Control': 'no-store' } }) }
}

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
    await Promise.all(keys.filter((key) => key.startsWith(RUNTIME_PREFIX) &&
      ![STATIC_CACHE, PUBLIC_CACHE].includes(key)).map((key) => caches.delete(key)))
    for (const [name, policy] of [[STATIC_CACHE, STATIC_POLICY], [PUBLIC_CACHE, PUBLIC_POLICY]]) {
      try { await prune(await caches.open(name), policy) } catch { /* Optional runtime caches. */ }
    }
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
  // Reachability checks must always hit the server, never a saved shell/file.
  if (url.pathname === '/connection-check.json') return
  // Leave authentication, third-party traffic and mutations to the network.
  if (request.method !== 'GET' || url.origin !== self.location.origin ||
      request.headers?.has('Authorization') || request.headers?.has('Cookie') ||
      request.headers?.has('X-Api-Key') || request.headers?.has('X-Auth-Token') ||
      request.cache === 'no-store' || url.pathname.startsWith('/__/')) return

  // The HTTP backend must explicitly designate these list/details responses
  // public. Credentialed requests and unknown query parameters bypass caching.
  const publicQuery = [...url.searchParams.keys()].every((key) =>
    ['search', 'category', 'status', 'priority', 'sort', 'page', 'limit'].includes(key))
  if (/^\/api\/public\/items(?:\/[1-9]\d*)?(?:\.json)?$/.test(url.pathname) && publicQuery && request.credentials === 'omit') {
    event.respondWith(networkFirst(event))
    return
  }
  if (url.pathname.startsWith('/api/')) return

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME)
      if (['/offline', '/offline/', '/offline.html'].includes(url.pathname)) {
        return (await cache.match('/offline.html')) || fetch(request)
      }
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
  } else if (!url.search && /^\/(?:images|icons|fonts|assets)\/.+\.(?:png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf)$/i.test(url.pathname)) {
    event.respondWith(cacheFirst(event))
  }
})
