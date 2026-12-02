// Manual browser verification with a disposable account, using deployed Firebase.
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, deleteUser } from 'firebase/auth'
import { collection, getDocs, deleteDoc, getFirestore, setLogLevel } from 'firebase/firestore/lite'
import { chromium, expect } from '@playwright/test'
import * as baskets from '../src/services/baskets.js'
import * as shopping from '../src/services/shopping.js'

setLogLevel('silent')
const origin = process.env.BASKETWISE_TEST_ORIGIN || 'https://endterm-project-c0b1a.web.app'
const env = Object.fromEntries((await readFile(new URL('../.env.local', import.meta.url), 'utf8')).split(/\r?\n/).filter((line) => line.includes('=')).map((line) => {
  const index = line.indexOf('=')
  return [line.slice(0, index).trim(), line.slice(index + 1).trim().replace(/^['"]|['"]$/g, '')]
}))
assert.equal(env.VITE_FIREBASE_PROJECT_ID, 'task-6-b7966')
const app = initializeApp({ projectId: env.VITE_FIREBASE_PROJECT_ID, apiKey: env.VITE_FIREBASE_API_KEY, appId: env.VITE_FIREBASE_APP_ID })
const email = `basketwise-trip-${randomUUID()}@example.com`
const password = randomUUID() + '!9a'
const browser = await chromium.launch({ channel: 'msedge', headless: true })
let registered = false
const alternateApp = initializeApp({ projectId: env.VITE_FIREBASE_PROJECT_ID, apiKey: env.VITE_FIREBASE_API_KEY, appId: env.VITE_FIREBASE_APP_ID }, 'final-isolation-check')
const alternateEmail = `basketwise-isolation-${randomUUID()}@example.com`
let alternateUser
const firestoreEndpoint = /^https:\/\/firestore\.googleapis\.com\//
const sizes = [[320, 568], [390, 844], [568, 320], [844, 390], [1280, 800]]
async function responsive(page, label) {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await fit(page)
    const small = await page.locator('button, input, select, textarea, .button').evaluateAll((elements) => elements.filter((element) => { const box = element.getBoundingClientRect(); return box.width > 0 && box.height > 0 && box.height < 43 }).map((element) => element.outerHTML.slice(0, 120)))
    assert.deepEqual(small, [], `${label} controls too small at ${width}px`)
  }
}
function minor(value) { return Math.round(Number(value) * 100) }
function independentTotals(seed, items, travelMinor) {
  // Exhaust all product-to-store assignments independently of application logic.
  const prices = (item, store) => seed.prices.filter((price) => price.productId === item.productId && price.storeId === store.id && price.currency === 'KZT').sort((a, b) => b.observedAt.localeCompare(a.observedAt))[0]
  const singles = seed.stores.map((store) => ({ name: store.name, total: items.reduce((sum, item) => sum + minor(prices(item, store).amount) * item.quantity, 0) + travelMinor }))
  let best = Infinity
  function enumerate(index, total, visited) {
    if (index === items.length) { best = Math.min(best, total + visited.size * travelMinor); return }
    for (const store of seed.stores) enumerate(index + 1, total + minor(prices(items[index], store).amount) * items[index].quantity, new Set([...visited, store.id]))
  }
  enumerate(0, 0, new Set())
  return { singles, best }
}
function currency(value) { return 'KZT ' + (value / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }

async function retryTransport(operation) {
  for (let attempt = 0; ; attempt++) {
    try { return await operation() }
    catch (error) {
      if (attempt >= 2 || !['auth/network-request-failed', 'unavailable', 'deadline-exceeded', 'unknown'].includes(error.code)) throw error
      console.log('Retrying an idempotent test setup/read after a transport failure.')
    }
  }
}
async function completeSignIn(page, success) {
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    const alert = page.getByRole('alert')
    await expect(success.or(alert)).toBeVisible({ timeout: 45000 })
    if (await success.isVisible()) return
    assert.match(await alert.textContent(), /Check your internet connection and try again/)
    console.log('Observed authentication transport failure; verifying the visible retry path.')
  }
  throw new Error('Authentication did not recover after three visible retries.')
}
async function fit(page) { assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Viewport overflow') }
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  page.on('requestfailed', (request) => { if (new URL(request.url()).hostname === 'firestore.googleapis.com') console.warn('Firestore request failed:', request.failure()?.errorText) })
  await page.goto(origin + '/#/signup', { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill('weak123')
  await page.getByLabel('Confirm password', { exact: true }).fill('weak123')
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Use at least 8 characters, one number, and one special character.')
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  registered = true
  await expect(page.getByRole('heading', { name: 'Profile', exact: true })).toBeVisible({ timeout: 45000 })
  await page.goto(origin + '/#/baskets', { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Basket name', { exact: true }).fill('Shopping trip verification')
  await page.getByLabel('Budget (KZT, optional)', { exact: true }).fill('20000')
  const rejectWrite = async (route) => route.request().url().includes(':commit')
    ? route.fulfill({ status: 403, json: { error: { status: 'PERMISSION_DENIED', message: 'Intentional verification failure' } } }) : route.continue()
  await page.route(firestoreEndpoint, rejectWrite)
  await page.getByRole('button', { name: 'Create basket', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Access was denied', { timeout: 45000 })
  await expect(page.getByLabel('Basket name', { exact: true })).toHaveValue('Shopping trip verification')
  await page.unroute(firestoreEndpoint, rejectWrite)
  await page.getByRole('button', { name: 'Create basket', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Shopping trip verification', exact: true })).toBeVisible({ timeout: 45000 })
  const basketUrl = page.url()
  const basketId = basketUrl.split('/baskets/')[1]
  const auth = getAuth(app)
  await retryTransport(() => signInWithEmailAndPassword(auth, email, password))
  alternateUser = (await retryTransport(async () => {
    try { return await createUserWithEmailAndPassword(getAuth(alternateApp), alternateEmail, password) }
    catch (error) {
      if (error.code === 'auth/email-already-in-use') return signInWithEmailAndPassword(getAuth(alternateApp), alternateEmail, password)
      throw error
    }
  })).user
  assert.equal((await baskets.listBaskets(auth.currentUser.uid)).length, 1, 'Failed write/retry must create only one basket')
  const seed = JSON.parse(await readFile(new URL('../src/api/products.seed.json', import.meta.url), 'utf8'))
  for (let index = 0; index < 2; index++) await baskets.updateBasket(auth.currentUser.uid, basketId, { type: 'add', product: seed.products[index], quantity: index + 1 }, randomUUID())
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByRole('link', { name: 'Compare shopping options', exact: true }).click()
  await expect(page.locator('.shopping-option button').first()).toBeVisible({ timeout: 45000 })
  await page.getByLabel('Travel cost per store (KZT)', { exact: true }).fill('12.50')
  const oracle = independentTotals(seed, [{ productId: seed.products[0].id, quantity: 1 }, { productId: seed.products[1].id, quantity: 2 }], 1250)
  for (const expected of oracle.singles) {
    const card = page.locator('.shopping-option').filter({ has: page.getByRole('heading', { name: expected.name, exact: true }) })
    await expect(card.locator('.shopping-option-total')).toHaveText(currency(expected.total))
  }
  const recommended = page.locator('.shopping-option').filter({ hasText: 'Lowest complete trip total' })
  await expect(recommended.locator('.shopping-option-total')).toHaveText(currency(oracle.best))
  await responsive(page, 'Basket comparison')
  await page.locator('.shopping-option button').first().click()
  await expect(page.locator('.shopping-quote .shopping-lines li')).toHaveCount(2)
  await fit(page)
  await mkdir(new URL('../test-results/', import.meta.url), { recursive: true })
  await page.screenshot({ path: fileURLToPath(new URL('../test-results/shopping-comparison-desktop.png', import.meta.url)) })
  await page.getByRole('button', { name: 'Save selected shopping plan', exact: true }).click()
  await expect(page.getByText('Saved shopping plan', { exact: true })).toBeVisible({ timeout: 45000 })
  const planId = page.url().split('/shopping-plans/')[1]
  const saved = await retryTransport(() => shopping.getShoppingPlan(auth.currentUser.uid, planId))
  assert.equal(saved.totalMinor, oracle.singles.find((entry) => entry.name === saved.title).total)
  assert.equal(saved.travelMinor, 1250)
  assert.equal(saved.budgetRemainingMinor, 2000000 - saved.totalMinor)
  assert.equal(saved.savingsMinor, Math.min(...oracle.singles.map((entry) => entry.total)) - saved.totalMinor)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Record purchase', exact: true }).click()
  await page.getByRole('button', { name: 'Confirm purchase record', exact: true }).click()
  await expect(page.getByText('Purchase recorded', { exact: true })).toBeVisible({ timeout: 45000 })
  const purchaseUrl = page.url()
  await responsive(page, 'Purchase details')
  assert.equal((await shopping.getPurchase(auth.currentUser.uid, planId)).snapshot.totalMinor, saved.totalMinor)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.locator('.shopping-quote .shopping-lines li')).toHaveCount(2)
  console.log('Browser comparison, travel settings, saved-plan refresh and purchase confirmation passed.')
  await page.goto(origin + '/#/dashboard?period=7', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Shopping dashboard', exact: true })).toBeVisible({ timeout: 45000 })
  await expect(page.getByRole('group', { name: 'Recorded trips', exact: true }).locator('.statistic-value')).toHaveText('1', { timeout: 45000 })
  await expect(page.getByRole('group', { name: 'Packages purchased', exact: true }).locator('.statistic-value')).toHaveText('3')
  await expect(page.getByRole('group', { name: 'Current draft baskets', exact: true }).locator('.statistic-value')).toHaveText('0')
  await expect(page.locator('.dashboard-statistics .statistic-value')).toHaveCount(6)
  const costText = await page.getByRole('group', { name: 'Total recorded cost', exact: true }).locator('.statistic-value').textContent()
  assert.equal(costText.replace(/\s/g, ' '), 'KZT ' + (saved.totalMinor / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
  const outage = (route) => route.fulfill({ status: 503, json: { error: { status: 'UNAVAILABLE', message: 'Intentional verification outage' } } })
  await page.route(firestoreEndpoint, outage)
  await page.getByRole('button', { name: 'Refresh statistics', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('unreachable', { timeout: 45000 })
  await expect(page.locator('.dashboard-statistics')).toHaveCount(0)
  await page.unroute(firestoreEndpoint, outage)
  await page.getByRole('button', { name: 'Try again', exact: true }).click()
  await expect(page.getByRole('group', { name: 'Recorded trips', exact: true }).locator('.statistic-value')).toHaveText('1', { timeout: 45000 })
  await responsive(page, 'Shopping dashboard')
  console.log('Independent store/split calculations, failed-write retry and private-read outage recovery passed.')
  await page.getByLabel('Trips visiting store', { exact: true }).selectOption(saved.storeIds[0])
  const dashboardUrl = page.url()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByLabel('Trips visiting store', { exact: true })).toHaveValue(saved.storeIds[0], { timeout: 45000 })
  await expect(page.getByRole('group', { name: 'Recorded trips', exact: true }).locator('.statistic-value')).toHaveText('1', { timeout: 45000 })
  await fit(page)
  await page.screenshot({ path: fileURLToPath(new URL('../test-results/shopping-dashboard-desktop.png', import.meta.url)), fullPage: true })
  await page.getByRole('region', { name: 'Product cost by category', exact: true }).getByRole('link').first().click()
  await expect(page.getByRole('heading', { name: 'Know what goes in your basket.', exact: true })).toBeVisible({ timeout: 45000 })
  assert.ok(page.url().includes('category='))
  await page.goBack()
  await expect(page.getByLabel('Trips visiting store', { exact: true })).toHaveValue(saved.storeIds[0], { timeout: 45000 })
  console.log('Dashboard totals match the saved purchase; filters, refresh and category navigation passed.')

  const mobileContext = await browser.newContext({ viewport: { width: 320, height: 568 } })
  const mobile = await mobileContext.newPage()
  await mobile.goto(purchaseUrl, { waitUntil: 'domcontentloaded' })
  await expect(mobile.getByRole('heading', { name: 'Login', exact: true })).toBeVisible({ timeout: 45000 })
  await mobile.getByLabel('Email', { exact: true }).fill(email)
  await mobile.getByLabel('Password', { exact: true }).fill('Deliberately-wrong!123')
  await mobile.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(mobile.getByRole('alert')).toBeVisible({ timeout: 45000 })
  await mobile.getByLabel('Password', { exact: true }).fill(password)
  await completeSignIn(mobile, mobile.getByText('Purchase recorded', { exact: true }))
  await fit(mobile)
  await mobile.screenshot({ path: fileURLToPath(new URL('../test-results/shopping-purchase-mobile.png', import.meta.url)) })
  await mobile.goto(dashboardUrl, { waitUntil: 'domcontentloaded' })
  await expect(mobile.getByRole('group', { name: 'Recorded trips', exact: true }).locator('.statistic-value')).toHaveText('1', { timeout: 45000 })
  await fit(mobile)
  await mobile.screenshot({ path: fileURLToPath(new URL('../test-results/shopping-dashboard-mobile.png', import.meta.url)), fullPage: true })
  await mobileContext.close()
  await responsive(page, 'Dashboard after mobile login')
  await page.getByRole('button', { name: 'Logout', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Login', exact: true })).toBeVisible()
  await page.getByLabel('Email', { exact: true }).fill(alternateEmail)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await completeSignIn(page, page.getByRole('heading', { name: 'Profile', exact: true }))
  await page.goto(origin + '/#/dashboard')
  await expect(page.getByRole('group', { name: 'Recorded trips', exact: true }).locator('.statistic-value')).toHaveText('0', { timeout: 45000 })
  for (const [url, heading] of [[basketUrl, 'Basket not found'], [origin + '/#/shopping-plans/' + planId, 'Shopping plan not found'], [purchaseUrl, 'Purchase record not found']]) {
    await page.goto(url)
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible({ timeout: 45000 })
    await expect(page.getByRole('heading', { name: 'Shopping trip verification', exact: true })).toHaveCount(0)
  }
  const cachedUrls = await page.evaluate(async () => {
    const urls = []
    for (const name of await caches.keys()) {
      const cache = await caches.open(name)
      for (const request of await cache.keys()) urls.push(request.url)
    }
    return urls
  })
  assert.equal(cachedUrls.some((url) => /firestore\.googleapis|identitytoolkit|basketwiseUsers/.test(url)), false)
  assert.equal(await page.evaluate(() => Object.values(localStorage).some((value) => value.includes('Shopping trip verification'))), false)
  await page.getByRole('button', { name: 'Logout', exact: true }).click()
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await completeSignIn(page, page.getByRole('heading', { name: 'Profile', exact: true }))
  console.log('Browser account switching, direct private URLs and cache privacy passed.')
  await page.goto(basketUrl, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('button', { name: 'Edit basket details', exact: true })).toBeDisabled({ timeout: 45000 })
  await expect(page.locator('.basket-line input')).toHaveCount(0)
  await page.getByRole('button', { name: 'Delete basket', exact: true }).click()
  await page.getByRole('button', { name: 'Confirm delete basket', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'My baskets', exact: true })).toBeVisible({ timeout: 45000 })
  await page.goto(origin + '/#/purchases', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.basket-card')).toHaveCount(1)
  await responsive(page, 'Purchase history')
  await page.locator('.basket-card').click()
  await expect(page.getByText('Purchase recorded', { exact: true })).toBeVisible({ timeout: 45000 })
  await page.goto(origin + '/#/dashboard', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('group', { name: 'Recorded trips', exact: true }).locator('.statistic-value')).toHaveText('1', { timeout: 45000 })
  await fit(page)
  await page.getByRole('button', { name: 'Logout', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Login', exact: true })).toBeVisible({ timeout: 45000 })
  await expect(page.locator('.dashboard-statistics')).toHaveCount(0)
  console.log('Fresh mobile login, purchased-basket locking and history after basket deletion passed.')
} finally {
  await browser.close()
  if (registered) {
    const auth = getAuth(app)
    if (!auth.currentUser) await retryTransport(() => signInWithEmailAndPassword(auth, email, password))
    for (const resource of ['baskets', 'shoppingPlans', 'purchases']) {
      const records = await getDocs(collection(getFirestore(app), 'basketwiseUsers', auth.currentUser.uid, resource))
      await Promise.all(records.docs.map((record) => deleteDoc(record.ref)))
    }
    await deleteUser(auth.currentUser)
    console.log('Disposable browser account and shopping records cleaned up.')
  }
  if (alternateUser) await deleteUser(alternateUser)
  await deleteApp(alternateApp)
  await deleteApp(app)
}
