import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'

const template = await readFile(new URL('../pwa/sw.js', import.meta.url), 'utf8')
const urls = ['/index.html', '/offline.html', '/assets/app.js', '/assets/page.js', '/assets/app.css', '/icons/icon-192.png']

function worker({ failInstall = false, networkFails = false, networkStatus = 200 } = {}) {
  const events = new Map()
  const stores = new Map()
  const calls = { claimed: 0, skipped: 0, requests: [], network: [] }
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
        async match(path) { return store.get(path)?.clone() },
      }
    },
    async keys() { return [...stores.keys()] },
    async delete(name) { return stores.delete(name) },
  }
  vm.runInNewContext(template
    .replace('"__BUILD_VERSION__"', '"test-v2"')
    .replace('["__PRECACHE_URLS__"]', JSON.stringify(urls)), {
    self: {
      location: { origin: 'https://itemspace.test' },
      clients: { async claim() { calls.claimed++ } },
      async skipWaiting() { calls.skipped++ },
      addEventListener(type, handler) { events.set(type, handler) },
    },
    caches, URL, Response,
    Request: class extends Request {
      constructor(url, options) { super(new URL(url, 'https://itemspace.test'), options) }
    },
    async fetch(request) {
      calls.network.push(request)
      if (networkFails) throw new Error('Offline')
      return new Response('network', { status: networkStatus })
    },
  })
  async function lifecycle(type, extra = {}) {
    let promise
    events.get(type)({ ...extra, waitUntil(value) { promise = value } })
    await promise
  }
  function fetchRequest(path, options = {}) {
    let response
    events.get('fetch')({
      request: { url: new URL(path, 'https://itemspace.test').href, method: 'GET', mode: 'cors', ...options },
      respondWith(value) { response = value },
    })
    return response
  }
  return { calls, stores, caches, lifecycle, fetchRequest }
}

test('installation precaches every shell file without forcing activation', async () => {
  const sw = worker()
  await sw.lifecycle('install')
  assert.equal(sw.stores.get('itemspace-shell-test-v2').size, urls.length)
  assert.ok(sw.calls.requests.every((request) => request.cache === 'reload'))
  assert.equal(sw.calls.skipped, 0)
})

test('failed installation removes the incomplete new cache and preserves the previous version', async () => {
  const sw = worker({ failInstall: true })
  await sw.caches.open('itemspace-shell-old')
  await assert.rejects(sw.lifecycle('install'), /Download failed/)
  assert.deepEqual([...sw.stores.keys()], ['itemspace-shell-old'])
})

test('activation removes only outdated Itemspace caches and claims open clients', async () => {
  const sw = worker()
  await sw.lifecycle('install')
  await sw.caches.open('itemspace-shell-old')
  await sw.caches.open('another-app-cache')
  await sw.lifecycle('activate')
  assert.deepEqual([...sw.stores.keys()].sort(), ['another-app-cache', 'itemspace-shell-test-v2'])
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
    sw.stores.get('itemspace-shell-test-v2').delete('/index.html')
    const response = await sw.fetchRequest('/', { mode: 'navigate' })
    assert.match(await response.text(), /offline.html$/)
  }
})

test('API, authentication, external requests and mutations bypass the shell cache', () => {
  const sw = worker()
  assert.equal(sw.fetchRequest('/api/items'), undefined)
  assert.equal(sw.fetchRequest('/__/auth/handler'), undefined)
  assert.equal(sw.fetchRequest('https://identitytoolkit.googleapis.com/auth'), undefined)
  assert.equal(sw.fetchRequest('/index.html', { method: 'POST' }), undefined)
})
