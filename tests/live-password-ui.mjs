// Real Firebase password-change verification using one disposable account.
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, deleteUser } from 'firebase/auth'
import { chromium, expect } from '@playwright/test'

const origin = process.env.BASKETWISE_TEST_ORIGIN || 'https://endterm-project-c0b1a.web.app'
const env = Object.fromEntries((await readFile(new URL('../.env.local', import.meta.url), 'utf8')).split(/\r?\n/).filter((line) => line.includes('=')).map((line) => { const index = line.indexOf('='); return [line.slice(0, index).trim(), line.slice(index + 1).trim().replace(/^['"]|['"]$/g, '')] }))
assert.equal(env.VITE_FIREBASE_PROJECT_ID, 'task-6-b7966')
const app = initializeApp({ projectId: env.VITE_FIREBASE_PROJECT_ID, apiKey: env.VITE_FIREBASE_API_KEY, appId: env.VITE_FIREBASE_APP_ID })
const auth = getAuth(app)
const email = `password-check-${randomUUID()}@example.com`
const original = randomUUID() + '!8a'
const replacement = randomUUID() + '!9b'
let account
const browser = await chromium.launch({ channel: 'msedge', headless: true })
async function retry(operation) {
  for (let attempt = 0; ; attempt++) {
    try { return await operation() } catch (error) { if (attempt >= 2 || error.code !== 'auth/network-request-failed') throw error }
  }
}
try {
  account = (await retry(async () => {
    try { return await createUserWithEmailAndPassword(auth, email, original) }
    catch (error) { if (error.code === 'auth/email-already-in-use') return signInWithEmailAndPassword(auth, email, original); throw error }
  })).user
  const uid = account.uid
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  await page.goto(origin + '/#/login', { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(original)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Profile', exact: true })).toBeVisible({ timeout: 45000 })
  await page.getByRole('button', { name: 'Change password', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Change password', exact: true })
  await expect(dialog).toBeVisible()
  await page.getByLabel('Current password', { exact: true }).fill(original)
  await page.getByLabel('New password', { exact: true }).fill(replacement)
  await page.getByLabel('Confirm new password', { exact: true }).fill('Mismatch123!')
  await page.getByRole('button', { name: 'Save new password', exact: true }).click()
  await expect(dialog.getByRole('alert')).toHaveText('New passwords do not match.')
  await page.getByLabel('Current password', { exact: true }).fill('Wrong-current-password123!')
  await page.getByLabel('Confirm new password', { exact: true }).fill(replacement)
  await page.getByRole('button', { name: 'Save new password', exact: true }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Your current password is incorrect.', { timeout: 45000 })
  // A rejected change leaves the original password valid.
  await retry(() => signInWithEmailAndPassword(auth, email, original))
  await page.getByLabel('Current password', { exact: true }).fill(original)
  for (const [width, height] of [[320, 568], [390, 844], [568, 320], [844, 390], [1280, 720]]) {
    await page.setViewportSize({ width, height })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Modal horizontal overflow')
    const rect = await dialog.boundingBox()
    assert.ok(rect.x >= 0 && rect.y >= 0 && rect.width <= width && rect.height <= height, `Dialog outside ${width}x${height}`)
  }
  await mkdir(new URL('../test-results/password/', import.meta.url), { recursive: true })
  await page.screenshot({ path: 'test-results/password/change-password-desktop.png' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: 'test-results/password/change-password-mobile.png' })
  await page.getByRole('button', { name: 'Save new password', exact: true }).click()
  await expect(dialog).not.toBeVisible({ timeout: 45000 })
  await expect(page.getByText('Password changed. Use your new password next time you sign in.', { exact: true })).toBeVisible()
  for (const label of ['Current password', 'New password', 'Confirm new password']) assert.equal(await page.getByLabel(label, { exact: true }).inputValue(), '')
  assert.equal(await page.evaluate((passwords) => Object.values(localStorage).some((stored) => passwords.some((password) => stored.includes(password))), [original, replacement]), false)
  await signOut(auth)
  await assert.rejects(retry(() => signInWithEmailAndPassword(auth, email, original)), (error) => ['auth/invalid-credential', 'auth/wrong-password'].includes(error.code))
  await retry(() => signInWithEmailAndPassword(auth, email, replacement))
  assert.equal(auth.currentUser.uid, uid)
  await page.getByRole('button', { name: 'Logout', exact: true }).last().click()
  await expect(page.getByRole('heading', { name: 'Login', exact: true })).toBeVisible({ timeout: 45000 })
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(replacement)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Profile', exact: true })).toBeVisible({ timeout: 45000 })
  await page.getByRole('button', { name: 'Change password', exact: true }).click()
  await expect(page.getByLabel('Current password', { exact: true })).toHaveValue('')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(dialog).not.toBeVisible()
  console.log('Real reauthentication, wrong-current rejection, confirmed change, old-password rejection, new-password login, unchanged UID, cleared fields and five modal sizes passed.')
} finally {
  await browser.close()
  if (account) {
    if (!auth.currentUser) {
      try { await retry(() => signInWithEmailAndPassword(auth, email, replacement)) }
      catch { await retry(() => signInWithEmailAndPassword(auth, email, original)) }
    }
    await retry(() => deleteUser(auth.currentUser))
  }
  await deleteApp(app)
  console.log('Disposable password-verification account removed.')
}
