import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'

const html = await readFile(new URL('../public/offline.html', import.meta.url), 'utf8')
const script = html.match(/<script>([\s\S]+)<\/script>/)[1]

async function page(pathname = '/offline', search = '') {
  const elements = new Map(['retry', 'connection', 'feedback'].map((key) => [key, {
    textContent: '', disabled: false, listeners: {},
    addEventListener(name, handler) { this.listeners[name] = handler },
  }]))
  const events = {}
  const state = { online: false, reloads: 0, target: null, checks: [] }
  vm.runInNewContext(script, {
    document: { getElementById: (id) => elements.get(id), addEventListener() {}, visibilityState: 'visible' },
    window: { addEventListener: (type, handler) => { events[type] = handler } },
    location: { pathname, search, origin: 'https://endterm-project.test',
      reload: () => { state.reloads++ }, replace: (target) => { state.target = target } },
    URL, URLSearchParams, AbortController, setTimeout, clearTimeout,
    setInterval() {},
    async fetch(url, options) {
      state.checks.push({ url, options })
      if (!state.online) throw new Error('Offline')
      return { ok: true, json: async () => ({ app: 'endterm-project', status: 'ok' }) }
    },
  })
  await new Promise(setImmediate)
  return { state, elements, events }
}

test('the standalone offline page has inline styling and recovery without React or external resources', async () => {
  assert.match(html, /<style>/)
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+(?:stylesheet|preload)/)
  assert.match(html, /Retry Connection/)
  const { state, elements } = await page()
  assert.match(elements.get('connection').textContent, /Offline/)
  assert.equal(elements.get('retry').disabled, false)
  assert.equal(state.checks[0].options.cache, 'no-store')
  assert.equal(state.checks[0].options.credentials, 'omit')
  await elements.get('retry').listeners.click()
  assert.match(elements.get('feedback').textContent, /Still unable/)
  assert.equal(state.target, null)
})

test('Retry Connection resumes a failed original navigation only after verified recovery', async () => {
  const { state, elements } = await page('/')
  assert.equal(state.reloads, 0)
  state.online = true
  await elements.get('retry').listeners.click()
  assert.equal(state.reloads, 1)
})

test('online signals recheck the connection before automatically resuming a fallback navigation', async () => {
  const { state, events } = await page('/unavailable-page')
  await events.online()
  assert.equal(state.reloads, 0)
  state.online = true
  await events.online()
  assert.equal(state.reloads, 1)
})

test('the dedicated offline page safely handles return URLs and invalid inputs', async () => {
  for (const [target, expected] of [
    ['/#/items/1', 'https://endterm-project.test/#/items/1'],
    ['https://example.com', '/#/'],
    ['/offline', '/#/'],
    ['http://[', 'https://endterm-project.test/#/'],
  ]) {
    const { state, elements } = await page('/offline', '?returnTo=' + encodeURIComponent(target))
    state.online = true
    await elements.get('retry').listeners.click()
    assert.equal(state.target, expected)
  }
})
