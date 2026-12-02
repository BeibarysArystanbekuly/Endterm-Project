import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'

const template = await readFile(new URL('../pwa/sw.js', import.meta.url), 'utf8')
const urls = ['/index.html', '/offline.html', '/assets/app.js', '/assets/page.js', '/assets/app.css', '/icons/icon-192.png']

function worker(options = {}) {
  const { failInstall = false } = options
  const events = new Map()
  const stores = new Map()
  const calls = { claimed: 0, skipped: 0, requests: [], network: [] }
  const keyFor = (key) => typeof key === 'string' ? key : new URL(key.url).pathname + new URL(key.url).search
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map())
      const store = stores.get(name)
      return {
        async addAll(requests) {
          calls.requests.push(...requests)
          if (failInstall) throw new Error('Download failed')
          requests.forEach((request) => store.set(new URL(request.url).pathname, new Response(request.url)))
        },
        async match(path) { return store.get(keyFor(path))?.clone() },
        async put(key, response) { if (options.quotaFails) throw new Error('Quota'); store.set(keyFor(key), response.clone()) },
        async delete(key) { return store.delete(keyFor(key)) },
        async keys() { return [...store.keys()].map((key) => new Request(new URL(key, 'https://endterm-project.test'))) },
      }
    },
    async keys() { return [...stores.keys()] },
    async delete(name) { return stores.delete(name) },
  }
  vm.runInNewContext(template
    .replace('"__BUILD_VERSION__"', '"test-v2"')
    .replace('["__PRECACHE_URLS__"]', JSON.stringify(urls)), {
    self: {
      location: { origin: 'https://endterm-project.test' },
      clients: { async claim() { calls.claimed++ } },
      async skipWaiting() { calls.skipped++ },
      addEventListener(type, handler) { events.set(type, handler) },
    },
    caches, URL, Response, Headers, AbortController,
    setTimeout: (callback, delay) => setTimeout(callback, options.fastTimeout ? 1 : delay), clearTimeout,
    Request: class extends Request {
      constructor(url, options) { super(new URL(url.url || url, 'https://endterm-project.test'), { credentials: url.credentials, ...options }) }
    },
    async fetch(request) {
      calls.network.push(request)
      if (options.hangs) return new Promise((resolve, reject) => request.signal.addEventListener('abort', () => reject(new Error('Timeout'))))
      if (options.networkFails) throw new Error('Offline')
      return new Response(options.body || 'network', { status: options.networkStatus || 200, headers: options.headers })
    },
  })
  async function lifecycle(type, extra = {}) {
    let promise
    events.get(type)({ ...extra, waitUntil(value) { promise = value } })
    await promise
  }
  function fetchRequest(path, options = {}) {
    let response
    const pending = []
    events.get('fetch')({
      request: { url: new URL(path, 'https://endterm-project.test').href, method: 'GET', mode: 'cors', headers: new Headers(), credentials: 'omit', ...options },
      respondWith(value) { response = value },
      waitUntil(value) { pending.push(value) },
    })
    return response && Promise.resolve(response).then(async (value) => { await Promise.all(pending); return value })
  }
  return { calls, stores, caches, lifecycle, fetchRequest }
}

test('installation precaches every shell file without forcing activation', async () => {
  const sw = worker()
  await sw.lifecycle('install')
  assert.equal(sw.stores.get('endterm-project-shell-test-v2').size, urls.length)
  assert.ok(sw.calls.requests.every((request) => request.cache === 'reload'))
  assert.equal(sw.calls.skipped, 0)
})

test('failed installation removes the incomplete new cache and preserves the previous version', async () => {
  const sw = worker({ failInstall: true })
  await sw.caches.open('endterm-project-shell-old')
  await assert.rejects(sw.lifecycle('install'), /Download failed/)
  assert.deepEqual([...sw.stores.keys()], ['endterm-project-shell-old'])
})

test('activation removes only outdated Endterm Project caches and claims open clients', async () => {
  const sw = worker()
  await sw.lifecycle('install')
  await sw.caches.open('endterm-project-shell-old')
  await sw.caches.open('another-app-cache')
  await sw.lifecycle('activate')
  assert.deepEqual([...sw.stores.keys()].sort(), ['another-app-cache', 'endterm-project-runtime-public-v1', 'endterm-project-runtime-static-v1', 'endterm-project-shell-test-v2'])
  assert.equal(sw.calls.claimed, 1)
})

test('only the explicit update message skips waiting', async () => {
  const sw = worker()
  await sw.lifecycle('message', { data: { type: 'OTHER' } })
  assert.equal(sw.calls.skipped, 0)
  await sw.lifecycle('message', { data: { type: 'SKIP_WAITING' } })
  assert.equal(sw.calls.skipped, 1)
})

test('offline navigation and lazy JS/CSS use the current complete shell', async () => {
  const sw = worker({ networkFails: true })
  await sw.lifecycle('install')
  const html = await sw.fetchRequest('/?source=installed', { mode: 'navigate' })
  assert.match(await html.text(), /index.html$/)
  for (const asset of ['/assets/page.js', '/assets/app.css', '/icons/icon-192.png']) {
    assert.equal((await sw.fetchRequest(asset)).status, 200)
  }
  assert.equal(sw.calls.network.length, 0)
})

test('missing shell uses the offline page on network errors and HTTP failures', async () => {
  for (const options of [{ networkFails: true }, { networkStatus: 503 }]) {
    const sw = worker(options)
    await sw.lifecycle('install')
    sw.stores.get('endterm-project-shell-test-v2').delete('/index.html')
    const response = await sw.fetchRequest('/', { mode: 'navigate' })
    assert.match(await response.text(), /offline.html$/)
  }
})

test('the dedicated offline route is available from cache without the application shell', async () => {
  const sw = worker({ networkFails: true })
  await sw.lifecycle('install')
  sw.stores.get('endterm-project-shell-test-v2').delete('/index.html')
  for (const route of ['/offline', '/offline/', '/offline.html']) {
    assert.match(await (await sw.fetchRequest(route, { mode: 'navigate' })).text(), /offline.html$/)
  }
  assert.equal(sw.calls.network.length, 0)
})

test('reachability checks always bypass the worker, even without no-store', () => {
  const sw = worker()
  assert.equal(sw.fetchRequest('/connection-check.json'), undefined)
})

test('API, authentication, external requests and mutations bypass the shell cache', () => {
  const sw = worker()
  assert.equal(sw.fetchRequest('/api/items'), undefined)
  assert.equal(sw.fetchRequest('/__/auth/handler'), undefined)
  assert.equal(sw.fetchRequest('https://identitytoolkit.googleapis.com/auth'), undefined)
  assert.equal(sw.fetchRequest('/index.html', { method: 'POST' }), undefined)
})

const publicHeaders = { 'Cache-Control': 'public, max-age=60', 'Content-Type': 'application/json' }

test('public list and detail data use network first, then a labelled offline copy', async () => {
  const options = { headers: publicHeaders, body: '{"name":"First"}' }
  const sw = worker(options)
  for (const route of ['/api/public/items?page=1', '/api/public/items/1']) {
    assert.equal(await (await sw.fetchRequest(route)).text(), '{"name":"First"}')
  }
  options.body = '{"name":"Latest"}'
  assert.equal(await (await sw.fetchRequest('/api/public/items/1')).text(), options.body)
  options.networkFails = true
  const cached = await sw.fetchRequest('/api/public/items/1')
  assert.equal(cached.headers.get('X-Endterm-Project-Data-Source'), 'cache')
  assert.equal(await cached.text(), options.body)
  assert.equal((await sw.fetchRequest('/api/public/items/99')).status, 503)
})

test('runtime static assets are cache-first and remain available offline', async () => {
  const options = { headers: { 'Cache-Control': 'public, max-age=3600' } }
  const sw = worker(options)
  await sw.fetchRequest('/images/photo.webp')
  options.networkFails = true
  assert.equal((await sw.fetchRequest('/images/photo.webp')).status, 200)
  assert.equal(sw.calls.network.length, 1)
  assert.equal((await sw.fetchRequest('/fonts/missing.woff2')).status, 503)
})

test('authenticated requests and unapproved paths or query parameters are never intercepted', () => {
  const sw = worker()
  assert.equal(sw.fetchRequest('/api/public/items', { credentials: 'include' }), undefined)
  assert.equal(sw.fetchRequest('/api/public/items', { headers: new Headers({ Authorization: 'Bearer secret' }) }), undefined)
  assert.equal(sw.fetchRequest('/api/public/items?token=secret'), undefined)
  assert.equal(sw.fetchRequest('/api/profile'), undefined)
  assert.equal(sw.fetchRequest('/images/photo.webp?token=secret'), undefined)
})

test('private, no-store, HTML and error responses cannot become cached public API data', async () => {
  for (const headers of [
    { ...publicHeaders, 'Cache-Control': 'private' },
    { ...publicHeaders, 'Cache-Control': 'public, no-store' },
    { ...publicHeaders, 'Content-Type': 'text/html' },
    { ...publicHeaders, Vary: 'Authorization' },
  ]) {
    const options = { headers }
    const sw = worker(options)
    await sw.fetchRequest('/api/public/items')
    options.networkFails = true
    assert.equal((await sw.fetchRequest('/api/public/items')).status, 503)
  }
})

test('a 404 invalidates a saved detail and storage failure does not break online reads', async () => {
  const options = { headers: publicHeaders }
  const sw = worker(options)
  await sw.fetchRequest('/api/public/items/1')
  options.networkStatus = 404
  assert.equal((await sw.fetchRequest('/api/public/items/1')).status, 404)
  options.networkFails = true
  assert.equal((await sw.fetchRequest('/api/public/items/1')).status, 503)
  const noStorage = worker({ headers: publicHeaders, quotaFails: true })
  assert.equal((await noStorage.fetchRequest('/api/public/items')).status, 200)
})

test('runtime public cache is bounded and expired entries are removed', async () => {
  const options = { headers: publicHeaders }
  const sw = worker(options)
  for (let id = 1; id <= 55; id++) await sw.fetchRequest(`/api/public/items/${id}`)
  const cache = sw.stores.get('endterm-project-runtime-public-v1')
  assert.equal(cache.size, 50)
  assert.equal(cache.has('/api/public/items/1'), false)
  cache.set('/api/public/items/55', new Response('{}', { headers: { ...publicHeaders, 'X-Endterm-Project-Cached-At': '1' } }))
  options.networkFails = true
  assert.equal((await sw.fetchRequest('/api/public/items/55')).status, 503)
  assert.equal(cache.has('/api/public/items/55'), false)
})

test('network timeouts and server failures use a saved public copy', async () => {
  const options = { headers: publicHeaders, fastTimeout: true }
  const sw = worker(options)
  await sw.fetchRequest('/api/public/items')
  options.hangs = true
  assert.equal((await sw.fetchRequest('/api/public/items')).headers.get('X-Endterm-Project-Data-Source'), 'cache')
  options.hangs = false
  options.networkStatus = 503
  assert.equal((await sw.fetchRequest('/api/public/items')).headers.get('X-Endterm-Project-Data-Source'), 'cache')
})

test('concurrent static downloads cannot exceed the entry bound', async () => {
  const sw = worker({ headers: { 'Cache-Control': 'public, max-age=3600' } })
  await Promise.all(Array.from({ length: 65 }, (_, id) => sw.fetchRequest(`/images/photo-${id}.webp`)))
  assert.equal(sw.stores.get('endterm-project-runtime-static-v1').size, 60)
})
