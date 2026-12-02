// Manual end-to-end verification against deployed Firebase services.
// Creates one disposable account and removes its baskets and account afterward.
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, signInWithEmailAndPassword, deleteUser } from 'firebase/auth'
import { collection, deleteDoc, getDocs, getFirestore } from 'firebase/firestore/lite'
import { chromium, expect } from '@playwright/test'

const origin = process.env.BASKETWISE_TEST_ORIGIN || 'https://endterm-project-c0b1a.web.app'
const env = Object.fromEntries((await readFile(new URL('../.env.local', import.meta.url), 'utf8')).split(/\r?\n/).filter((line) => line.includes('=')).map((line) => {
  const index = line.indexOf('=')
  return [line.slice(0, index).trim(), line.slice(index + 1).trim().replace(/^['"]|['"]$/g, '')]
}))
assert.equal(env.VITE_FIREBASE_PROJECT_ID, 'task-6-b7966')
const email = `basketwise-browser-${randomUUID()}@example.com`
const password = randomUUID() + '!9a'
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const app = initializeApp({ projectId: env.VITE_FIREBASE_PROJECT_ID, apiKey: env.VITE_FIREBASE_API_KEY, appId: env.VITE_FIREBASE_APP_ID }, 'basket-browser-cleanup')
let registered = false
async function fit(page) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Page overflows the viewport')
}
async function login(page) {
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  await page.goto(origin + '/#/baskets', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Login', exact: true })).toBeVisible({ timeout: 20000 })
  await page.goto(origin + '/#/signup', { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  registered = true
  await expect(page.getByRole('heading', { name: 'Profile', exact: true })).toBeVisible({ timeout: 20000 })
  await page.goto(origin + '/#/baskets', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Create basket', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText(/basket name/)
  await page.getByLabel('Basket name', { exact: true }).fill('Weekly test groceries')
  await page.getByLabel('Budget (KZT, optional)', { exact: true }).fill('10000')
  await page.getByLabel('Notes (optional)', { exact: true }).fill('Remember reusable bags')
  await page.getByRole('button', { name: 'Create basket', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Weekly test groceries', exact: true })).toBeVisible({ timeout: 20000 })
  const basketUrl = page.url()
  await fit(page)
  console.log('Protected routing, account signup, validation and basket creation passed.')
  await page.getByRole('link', { name: 'Browse products to add', exact: true }).click()
  await expect(page.locator('.product-card').first()).toBeVisible()
  await page.locator('.product-card').first().click()
  await expect(page.getByRole('heading', { name: 'Add to a private basket', exact: true })).toBeVisible()
  await page.getByLabel('Number of packages', { exact: true }).fill('2')
  await page.getByRole('button', { name: 'Add to basket', exact: true }).click()
  await expect(page.getByText('Product added to your basket.', { exact: true })).toBeVisible({ timeout: 20000 })
  await page.getByRole('link', { name: 'Open selected basket', exact: true }).click()
  await expect(page.locator('.basket-line')).toHaveCount(1)
  await page.locator('.basket-line input').fill('5')
  await page.getByRole('button', { name: 'Update quantity', exact: true }).click()
  await expect(page.getByText('Package quantity saved.', { exact: true })).toBeVisible({ timeout: 20000 })
  await page.getByRole('button', { name: 'Edit basket details', exact: true }).click()
  await page.getByLabel('Basket name', { exact: true }).fill('Renamed test groceries')
  await page.getByLabel('Budget (KZT, optional)', { exact: true }).fill('12000')
  await page.getByRole('button', { name: 'Save basket details', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Renamed test groceries', exact: true })).toBeVisible({ timeout: 20000 })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.locator('.basket-line input')).toHaveValue('5', { timeout: 20000 })
  await fit(page)
  await mkdir(new URL('../test-results/', import.meta.url), { recursive: true })
  await page.screenshot({ path: fileURLToPath(new URL('../test-results/baskets-live-desktop.png', import.meta.url)) })
  console.log('Product addition, package editing, metadata updates and refresh persistence passed.')
  const otherContext = await browser.newContext({ viewport: { width: 320, height: 568 } })
  const otherPage = await otherContext.newPage()
  await otherPage.goto(basketUrl, { waitUntil: 'domcontentloaded' })
  await expect(otherPage.getByRole('heading', { name: 'Login', exact: true })).toBeVisible({ timeout: 20000 })
  await login(otherPage)
  await expect(otherPage.getByRole('heading', { name: 'Renamed test groceries', exact: true })).toBeVisible({ timeout: 20000 })
  await expect(otherPage.locator('.basket-line input')).toHaveValue('5')
  await fit(otherPage)
  await otherPage.screenshot({ path: fileURLToPath(new URL('../test-results/baskets-live-mobile.png', import.meta.url)) })
  await otherContext.close()
  await page.getByRole('button', { name: 'Logout', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Login', exact: true })).toBeVisible({ timeout: 20000 })
  await expect(page.getByText('Renamed test groceries', { exact: true })).toHaveCount(0)
  await login(page)
  await expect(page.getByRole('heading', { name: 'Profile', exact: true })).toBeVisible({ timeout: 20000 })
  await page.goto(basketUrl, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Renamed test groceries', exact: true })).toBeVisible({ timeout: 20000 })
  console.log('A fresh mobile client and logout/login retained the account basket, with no viewport overflow.')
  await page.getByRole('button', { name: 'Remove product', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your basket is empty.', exact: true })).toBeVisible({ timeout: 20000 })
  await page.getByRole('button', { name: 'Delete basket', exact: true }).click()
  await page.getByRole('button', { name: 'Confirm delete basket', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'My baskets', exact: true })).toBeVisible({ timeout: 20000 })
  await expect(page.getByRole('status').filter({ hasText: '0 baskets' })).toBeVisible({ timeout: 20000 })
  console.log('Product removal and confirmed basket deletion passed.')
} finally {
  await browser.close()
  if (registered) {
    const auth = getAuth(app)
    await signInWithEmailAndPassword(auth, email, password)
    const records = await getDocs(collection(getFirestore(app), 'basketwiseUsers', auth.currentUser.uid, 'baskets'))
    await Promise.all(records.docs.map((record) => deleteDoc(record.ref)))
    await deleteUser(auth.currentUser)
    console.log('Browser verification account and all its baskets cleaned up.')
  }
  await deleteApp(app)
}
