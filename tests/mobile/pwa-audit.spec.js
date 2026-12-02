import { expect, test } from '@playwright/test'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { Buffer } from 'node:buffer'
import process from 'node:process'

// An isolated local origin lets us change a deployed version without touching
// production or relying on mocked service-worker network requests.
async function fixtureServer() {
  const root = fileURLToPath(new URL('../../dist/', import.meta.url))
  let version = 'one'
  const server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
      let relative = pathname === '/offline' ? 'offline.html' : pathname.replace(/^\//, '') || 'index.html'
      let filename = path.resolve(root, relative)
      if (!filename.startsWith(path.resolve(root) + path.sep)) { response.writeHead(403).end(); return }
      let bytes
      try { bytes = await readFile(filename) }
      catch { relative = 'index.html'; filename = path.join(root, relative); bytes = await readFile(filename) }
      if (relative === 'sw.js') bytes = Buffer.from(bytes.toString().replace(/const VERSION = "([^"]+)"/, `const VERSION = "$1-audit-${version}"`))
      if (relative === 'index.html') bytes = Buffer.from(bytes.toString().replace('</head>', `<meta name="audit-version" content="${version}"></head>`))
      const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' }
      response.setHeader('Content-Type', types[path.extname(relative)] || 'application/octet-stream')
      response.setHeader('Cache-Control', pathname.startsWith('/api/public/') ? 'public, max-age=0, must-revalidate' : 'no-store')
      response.end(bytes)
    } catch { response.writeHead(500).end() }
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    upgrade() { version = 'two' },
    async close() { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)) },
  }
}

async function controlled(page, origin) {
  await page.goto(origin + '/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
}

async function acceptanceOrigin() {
  return process.env.PWA_AUDIT_ORIGIN
    ? { origin: process.env.PWA_AUDIT_ORIGIN, async close() {} }
    : fixtureServer()
}

test('browser reports a valid installable manifest', async ({ playwright }, testInfo) => {
  const fixture = await acceptanceOrigin()
  // Installation is intentionally disallowed in Playwright's incognito contexts.
  // Use a new test-only profile, never the user's existing browser profile.
  const context = await playwright.chromium.launchPersistentContext(testInfo.outputPath('browser-profile'), {
    channel: testInfo.project.use.channel, headless: true,
  })
  try {
    const page = context.pages()[0]
    await controlled(page, fixture.origin)
    const cdp = await context.newCDPSession(page)
    const manifest = await cdp.send('Page.getAppManifest')
    expect(manifest.errors).toEqual([])
    expect(JSON.parse(manifest.data)).toMatchObject({ display: 'standalone', short_name: 'BasketWise' })
    await expect.poll(async () => (await cdp.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([])
  } finally { await context.close(); await fixture.close() }
})

test('a waiting update activates by button, reloads the new shell, and preserves browser data', async ({ page, context }) => {
  const fixture = await fixtureServer()
  try {
    await controlled(page, fixture.origin)
    await page.evaluate(() => localStorage.setItem('audit-preserved', 'keep-me'))
    const second = await context.newPage()
    await second.goto(fixture.origin + '/#/catalog/1')
    await expect(second.getByRole('heading', { name: 'Field notebook' })).toBeVisible()
    await expect(page.locator('meta[name="audit-version"]')).toHaveAttribute('content', 'one')
    const oldCaches = await page.evaluate(() => caches.keys())
    fixture.upgrade()
    await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update() })
    await expect(page.getByRole('button', { name: 'Update now' })).toBeVisible()
    await expect(page.locator('meta[name="audit-version"]')).toHaveAttribute('content', 'one')
    await page.getByRole('button', { name: 'Update now' }).click()
    await expect(page.locator('meta[name="audit-version"]')).toHaveAttribute('content', 'two')
    await expect(second.locator('meta[name="audit-version"]')).toHaveAttribute('content', 'two')
    expect(await page.evaluate(() => localStorage.getItem('audit-preserved'))).toBe('keep-me')
    const activeCaches = await page.evaluate(() => caches.keys())
    for (const name of oldCaches.filter((name) => name.startsWith('endterm-project-shell-'))) expect(activeCaches).not.toContain(name)
    expect(activeCaches.filter((name) => name.startsWith('endterm-project-shell-'))).toHaveLength(1)
    expect(await second.evaluate(async () => (await (await caches.open('endterm-project-runtime-public-v1')).keys()).length)).toBe(1)
  } finally { await fixture.close() }
})

test('real public HTTP list and details survive offline in the worker runtime cache', async ({ page, context }) => {
  const fixture = await acceptanceOrigin()
  try {
    await controlled(page, fixture.origin)
    await page.goto(fixture.origin + '/#/catalog')
    await expect(page.getByRole('link', { name: /Field notebook/ })).toBeVisible()
    await page.getByRole('link', { name: /Field notebook/ }).click()
    await expect(page.getByRole('heading', { name: 'Field notebook' })).toBeVisible()
    await expect.poll(() => page.evaluate(async () => (await (await caches.open('endterm-project-runtime-public-v1')).keys()).length)).toBe(2)
    await context.setOffline(true)
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Field notebook' })).toBeVisible()
    await expect(page.getByText(/Showing cached data/)).toBeVisible()
    await page.getByRole('link', { name: 'Browse catalog' }).click()
    await expect(page.getByRole('link', { name: /Field notebook/ })).toBeVisible()
    await expect(page.getByText(/Showing cached data/)).toBeVisible()
    await page.getByRole('link', { name: /Pocket toolkit/ }).click()
    await expect(page.getByRole('heading', { name: 'You’re offline.' })).toBeVisible()
    await context.setOffline(false)
    await expect(page.getByRole('heading', { name: 'Pocket toolkit' })).toBeVisible()
  } finally { await fixture.close() }
})


test('BasketWise products, detail routes and the offline page survive disconnection and reconnect', async ({ page, context }) => {
  const fixture = await acceptanceOrigin()
  try {
    await controlled(page, fixture.origin)
    await page.goto(fixture.origin + '/#/products')
    await expect(page.getByText('100 products found', { exact: true })).toBeVisible()
    await context.setOffline(true)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.getByText('100 products found', { exact: true })).toBeVisible()
    await page.locator('.product-card').first().click()
    await expect(page.getByRole('heading', { name: 'Price observations', exact: true })).toBeVisible()
    await expect(page.getByText(/Offline — BasketWise is unreachable/)).toBeVisible()
    await page.goto(fixture.origin + '/offline')
    await expect(page.getByRole('heading', { name: 'You’re offline.', exact: true })).toBeVisible()
    await page.getByRole('link', { name: 'Open saved products', exact: true }).click()
    await expect(page.getByText('100 products found', { exact: true })).toBeVisible()
    await context.setOffline(false)
    await expect(page.locator('.connection-indicator strong')).toHaveText('Online', { timeout: 20000 })
  } finally { await fixture.close() }
})
