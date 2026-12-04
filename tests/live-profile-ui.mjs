// Explicit live photo verification. Only disposable accounts are created/deleted.
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { initializeApp, deleteApp } from 'firebase/app'
import { createUserWithEmailAndPassword, getAuth, deleteUser, signInWithEmailAndPassword } from 'firebase/auth'
import { getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp, setLogLevel } from 'firebase/firestore/lite'
import { chromium, expect } from '@playwright/test'
import { getProfilePhoto } from '../src/services/profilePhoto.js'

setLogLevel('silent')
const origin = process.env.BASKETWISE_TEST_ORIGIN || 'https://endterm-project-c0b1a.web.app'
const env = Object.fromEntries((await readFile(new URL('../.env.local', import.meta.url), 'utf8')).split(/\r?\n/).filter((line) => line.includes('=')).map((line) => { const index = line.indexOf('='); return [line.slice(0, index).trim(), line.slice(index + 1).trim().replace(/^['"]|['"]$/g, '')] }))
const config = { projectId: env.VITE_FIREBASE_PROJECT_ID, apiKey: env.VITE_FIREBASE_API_KEY, appId: env.VITE_FIREBASE_APP_ID }
assert.equal(config.projectId, 'task-6-b7966')
const apps = [initializeApp(config), initializeApp(config, 'profile-other'), initializeApp(config, 'profile-guest')]
const accounts = []
const browser = await chromium.launch({ channel: 'msedge', headless: true })
async function retry(operation) {
  for (let attempt = 0; ; attempt++) {
    try { return await operation() } catch (error) { if (attempt >= 2 || !['auth/network-request-failed', 'unavailable', 'deadline-exceeded', 'unknown'].includes(error.code)) throw error }
  }
}
async function login(page, account) {
  await page.goto(origin + '/#/login', { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Email', { exact: true }).fill(account.email)
  await page.getByLabel('Password', { exact: true }).fill(account.password)
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    const heading = page.getByRole('heading', { name: 'Profile', exact: true })
    await expect(heading.or(page.getByRole('alert'))).toBeVisible({ timeout: 45000 })
    if (await heading.isVisible()) return
    assert.match(await page.getByRole('alert').textContent(), /internet connection/)
  }
  throw new Error('Profile login did not recover.')
}
async function denied(operation) { await assert.rejects(operation, (error) => error.code === 'permission-denied') }
try {
  for (const app of apps.slice(0, 2)) {
    const auth = getAuth(app)
    const account = { email: `profile-${randomUUID()}@example.com`, password: randomUUID() + '!8a', auth }
    const credential = await retry(() => createUserWithEmailAndPassword(auth, account.email, account.password))
    account.uid = credential.user.uid
    accounts.push(account)
  }
  const [owner, other] = accounts
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  await login(page, owner)
  await expect(page.getByRole('button', { name: 'Change picture', exact: true })).toBeEnabled({ timeout: 45000 })
  await expect(page.getByText(owner.uid, { exact: true })).toHaveCount(0)
  await expect(page.getByText('UID', { exact: true })).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
  await mkdir(new URL('../test-results/profile/', import.meta.url), { recursive: true })
  for (const [width, height] of [[1280, 720], [1440, 900], [390, 844], [320, 568], [568, 320]]) {
    await page.setViewportSize({ width, height })
    const size = await page.evaluate(() => ({ scroll: document.documentElement.scrollHeight, width: document.documentElement.scrollWidth, height: innerHeight, viewport: innerWidth }))
    assert.equal(size.width <= size.viewport, true, `Profile horizontal overflow at ${width}`)
    if (width === 1280 || width === 1440 || width === 390) assert.equal(size.scroll <= size.height, true, `Profile requires scrolling at ${width}x${height}: ${size.scroll}`)
  }
  await page.setViewportSize({ width: 1280, height: 720 })
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 400
    const context = canvas.getContext('2d'); context.fillStyle = '#c92537'; context.fillRect(0, 0, 640, 400)
    context.fillStyle = '#ffe9c7'; context.beginPath(); context.arc(320, 200, 120, 0, Math.PI * 2); context.fill()
    return canvas.toDataURL('image/png')
  })
  const upload = page.getByLabel('Choose profile picture', { exact: true })
  await upload.setInputFiles({ name: 'profile-test.png', mimeType: 'image/png', buffer: Buffer.from(png.split(',')[1], 'base64') })
  await expect(page.getByRole('button', { name: 'Save picture', exact: true })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Your profile picture' })).toBeVisible()
  await page.getByRole('button', { name: 'Save picture', exact: true }).click()
  await expect(page.getByText('Profile picture saved.', { exact: true })).toBeVisible({ timeout: 45000 })
  const saved = await retry(() => getProfilePhoto(owner.uid))
  assert.equal(saved.exists, true); assert.match(saved.photoData, /^data:image\/jpeg;base64,/); assert.ok(saved.photoData.length <= 90000)
  await expect(page.getByRole('img', { name: 'Your profile picture' })).toHaveJSProperty('naturalWidth', 256)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('img', { name: 'Your profile picture' })).toHaveAttribute('src', saved.photoData, { timeout: 45000 })
  await page.screenshot({ path: 'test-results/profile/profile-desktop.png', fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: 'test-results/profile/profile-mobile.png', fullPage: true })
  const reference = doc(getFirestore(apps[0]), 'basketwiseUsers', owner.uid, 'profile', 'main')
  const otherReference = doc(getFirestore(apps[1]), 'basketwiseUsers', owner.uid, 'profile', 'main')
  await denied(getDoc(otherReference))
  await denied(setDoc(otherReference, { ownerId: owner.uid, schemaVersion: 1, photoData: null, updatedAt: serverTimestamp() }))
  await denied(deleteDoc(otherReference))
  await denied(getDoc(doc(getFirestore(apps[2]), 'basketwiseUsers', owner.uid, 'profile', 'main')))
  await denied(updateDoc(reference, { photoData: 'data:image/svg+xml;base64,PHN2Zz4=', updatedAt: serverTimestamp() }))
  await denied(updateDoc(reference, { ownerId: other.uid, updatedAt: serverTimestamp() }))
  await denied(updateDoc(reference, { photoData: 'data:image/jpeg;base64,' + 'A'.repeat(90001), updatedAt: serverTimestamp() }))
  console.log('Photo upload, square normalization, refresh persistence, compact layout and backend isolation passed.')
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.getByRole('button', { name: 'Logout', exact: true }).last().click()
  await login(page, other)
  await expect(page.getByRole('button', { name: 'Change picture', exact: true })).toBeEnabled({ timeout: 45000 })
  await expect(page.getByRole('img', { name: 'Your profile picture' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Logout', exact: true }).last().click()
  await login(page, owner)
  await expect(page.getByRole('img', { name: 'Your profile picture' })).toHaveAttribute('src', saved.photoData, { timeout: 45000 })
  assert.equal(await page.evaluate((value) => Object.values(localStorage).some((stored) => stored.includes(value)), saved.photoData.slice(22, 100)), false)
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(page.getByText('Profile picture removed.', { exact: true })).toBeVisible({ timeout: 45000 })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('button', { name: 'Change picture', exact: true })).toBeEnabled({ timeout: 45000 })
  await expect(page.getByRole('img', { name: 'Your profile picture' })).toHaveCount(0)
  assert.equal((await retry(() => getProfilePhoto(owner.uid))).photoData, null)
  console.log('Photos remain account-specific after logout/login; removal persists without private localStorage copies.')
} finally {
  await browser.close()
  for (let index = 0; index < accounts.length; index++) {
    const account = accounts[index]
    if (!account.auth.currentUser) await retry(() => signInWithEmailAndPassword(account.auth, account.email, account.password))
    await retry(() => deleteDoc(doc(getFirestore(apps[index]), 'basketwiseUsers', account.uid, 'profile', 'main')))
    await retry(() => deleteUser(account.auth.currentUser))
  }
  await Promise.all(apps.map(deleteApp))
  console.log('Disposable profile accounts and records removed.')
}
