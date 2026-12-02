import { expect, test } from '@playwright/test'

// Deliberate fault injection in an isolated browser context; production is unchanged.
test('external API failures keep the catalog usable and permit the same lookup to retry', async ({ page }) => {
  let response = 'unavailable'
  const endpoint = 'https://world.openfoodfacts.org/api/v3/product/**'
  await page.route(endpoint, async (route) => {
    if (response === 'offline') return route.abort('internetdisconnected')
    if (response === 'timeout') { await new Promise((resolve) => setTimeout(resolve, 12000)); return route.abort().catch(() => {}) }
    if (response === 'malformed') return route.fulfill({ status: 200, contentType: 'application/json', body: '{broken' })
    const status = { unavailable: 503, limited: 429, missing: 404 }[response] || 200
    return route.fulfill({ status, json: response === 'success' ? { product: { code: '1234567890123', product_name: 'Recovery test milk', brands: 'Test dairy', quantity: '1 L', product_quantity: 1, product_quantity_unit: 'l', categories_tags: ['en:milk'] } } : {} })
  })
  await page.goto('/#/products')
  await expect(page.getByText('100 products found', { exact: true })).toBeVisible()
  await page.getByLabel('Product barcode', { exact: true }).fill('1234567890123')
  for (const [mode, message] of [
    ['unavailable', /temporarily unavailable/], ['limited', /request limit/],
    ['missing', /No product was found/], ['offline', /Could not reach/],
    ['timeout', /timed out/], ['malformed', /could not be read/],
  ]) {
    response = mode
    await page.getByRole('button', { name: 'Look up barcode', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText(message, { timeout: 18000 })
    await expect(page.getByText('100 products found', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Look up barcode', exact: true })).toBeEnabled()
  }
  response = 'success'
  await page.getByRole('button', { name: 'Look up barcode', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Recovery test milk' })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})


test('protected redirects show loading feedback while the sign-in module downloads', async ({ browser, baseURL }, testInfo) => {
  const { viewport, isMobile, hasTouch } = testInfo.project.use
  const context = await browser.newContext({ serviceWorkers: 'block', baseURL, viewport, isMobile, hasTouch })
  let release
  const pending = new Promise((resolve) => { release = resolve })
  try {
    const page = await context.newPage()
    let requested = false
    await page.route('**/assets/LoginPage-*.js', async (route) => { requested = true; await pending; await route.continue() })
    await page.goto('/#/dashboard', { waitUntil: 'domcontentloaded' })
    await expect.poll(() => requested, { timeout: 30000 }).toBe(true)
    await expect(page.locator('main').getByRole('status')).toHaveText('Loading sign-in…')
    release()
    await expect(page.getByRole('heading', { name: 'Login', exact: true })).toBeVisible()
  } finally { release(); await context.close() }
})
