import { expect, test } from '@playwright/test'
import { Buffer } from 'node:buffer'

const records = Array.from({ length: 12 }, (_, index) => ({
  id: index + 1,
  name: index ? `Item ${String(index + 1).padStart(2, '0')}` : 'A' + 'longunbrokenname'.repeat(8),
  description: 'A collection record with a long description. '.repeat(6),
  category: index % 2 ? 'Research' : 'Operations',
  status: 'Planned', priority: 'High', owner: 'Owner'.repeat(20), dueDate: '2026-12-01',
}))

test.beforeEach(async ({ page }) => {
  await page.addInitScript((items) => {
    // Isolated test context only: deterministic simulator delay/failure rate.
    Math.random = () => 0.5
    if (!localStorage.getItem('fake-init-data')) localStorage.setItem('fake-init-data', JSON.stringify(items))
  }, records)
})

async function noOverflow(page) {
  const overflowing = await page.evaluate(() => {
    const width = document.documentElement.clientWidth
    return [...document.querySelectorAll('body *')].filter((element) => {
      const box = element.getBoundingClientRect()
      return box.width && box.height && getComputedStyle(element).visibility !== 'hidden' &&
        !element.classList.contains('skip-link') && !element.classList.contains('sr-only') &&
        (box.right > width + 1 || box.left < -1)
    }).map((element) => `${element.tagName}.${element.className}`)
  })
  expect(overflowing).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}

async function touchTargets(page) {
  const small = await page.locator('button, input:not([type=hidden]), select, textarea, .button, .navigation a, .details-navigation a').evaluateAll((elements) =>
    elements.filter((element) => {
      const box = element.getBoundingClientRect()
      return box.width > 0 && box.height > 0 && (box.height < 43 || (element.tagName === 'BUTTON' && box.width < 43))
    }).map((element) => `${element.tagName}: ${element.textContent?.slice(0, 50)}`))
  expect(small).toEqual([])
  const overlaps = await page.locator('button, input:not([type=hidden]), select, textarea, .button').evaluateAll((elements) => {
    const boxes = elements.map((element) => ({ element, box: element.getBoundingClientRect() }))
      .filter(({ box }) => box.width && box.height)
    const collisions = []
    for (let first = 0; first < boxes.length; first++) {
      for (let second = first + 1; second < boxes.length; second++) {
        const a = boxes[first].box, b = boxes[second].box
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) {
          collisions.push([boxes[first].element.outerHTML.slice(0, 100), boxes[second].element.outerHTML.slice(0, 100)])
        }
      }
    }
    return collisions
  })
  expect(overlaps).toEqual([])
}

test('all routes fit the viewport with readable controls', async ({ page }, testInfo) => {
  for (const route of ['/', '/about', '/items', '/items/1', '/items/new', '/catalog', '/catalog/1', '/dashboard', '/login', '/signup', '/profile', '/offline', '/missing']) {
    await page.goto('/#' + route)
    await expect(page.locator('main h1').first()).toBeVisible()
    if (route === '/items' || route === '/items/1') await expect(page.locator('.item-card').first()).toBeVisible()
    if (route === '/items/1') await expect(page.getByLabel('Name', { exact: true })).toHaveValue(records[0].name)
    if (route === '/dashboard') await expect(page.getByRole('group', { name: 'Total items', exact: true })).toBeVisible()
    if (route === '/catalog') await expect(page.getByRole('link', { name: /Field notebook/ })).toBeVisible()
    if (route === '/catalog/1') await expect(page.getByRole('heading', { name: 'Field notebook' })).toBeVisible()
    if (route === '/login' || route === '/signup' || route === '/profile') await expect(page.getByLabel('Email', { exact: true })).toBeVisible()
    await noOverflow(page)
    await touchTargets(page)
    if (['/', '/items/1', '/dashboard', '/login'].includes(route)) {
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.screenshot({ path: testInfo.outputPath(route.replaceAll('/', '_') + '.png') })
    }
  }
  await page.goto('/offline.html')
  await expect(page.getByRole('button', { name: 'Retry Connection' })).toBeVisible()
  await noOverflow(page)
  await touchTargets(page)
})

test('account login, long profile values and logout remain usable with a mocked auth server', async ({ page }) => {
  const email = 'mobile'.repeat(10) + '@' + 'example'.repeat(6) + '.test'
  const uid = 'test-mobile-' + 'identity'.repeat(13)
  const now = Math.floor(Date.now() / 1000)
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const token = `${encode({ alg: 'none', typ: 'JWT' })}.${encode({ sub: uid, user_id: uid, email, iat: now, exp: now + 3600, auth_time: now })}.test-signature`
  await page.route('https://identitytoolkit.googleapis.com/**', async (route) => {
    const url = route.request().url()
    if (url.includes('accounts:signInWithPassword')) {
      await route.fulfill({ json: { localId: uid, email, idToken: token, refreshToken: 'test-only-refresh', expiresIn: '3600', registered: true } })
    } else if (url.includes('accounts:lookup')) {
      await route.fulfill({ json: { users: [{ localId: uid, email, emailVerified: true, providerUserInfo: [{ providerId: 'password', email, rawId: email }] }] } })
    } else await route.abort()
  })
  await page.goto('/#/login')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill('test-only-password')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Profile', exact: true })).toBeVisible()
  await expect(page.getByText(email, { exact: true })).toBeVisible()
  await expect(page.getByText(uid, { exact: true })).toBeVisible()
  await noOverflow(page)
  await touchTargets(page)
  await page.locator('main').getByRole('button', { name: 'Logout', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Login', exact: true })).toBeVisible()
})

test('mobile navigation opens, closes, supports Escape and follows links', async ({ page }, testInfo) => {
  await page.goto('/#/')
  const nav = page.getByRole('navigation', { name: 'Main navigation' })
  if (testInfo.project.name === 'desktop') {
    await expect(nav).toBeVisible()
    await expect(page.getByRole('button', { name: 'Open menu' })).toBeHidden()
    return
  }
  const menu = page.getByRole('button', { name: 'Open menu' })
  await expect(nav).toBeHidden()
  await menu.tap()
  await expect(nav).toBeVisible()
  await noOverflow(page)
  await touchTargets(page)
  await nav.getByRole('link', { name: 'Dashboard' }).tap()
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible()
  await expect(nav).toBeHidden()
  await menu.tap()
  await page.keyboard.press('Escape')
  await expect(nav).toBeHidden()
  await expect(menu).toBeFocused()
  await menu.tap()
  await page.locator('main h1').tap()
  await expect(nav).toBeHidden()
})

test('collection filters, pagination, CRUD and completion remain usable', async ({ page }) => {
  await page.goto('/#/items')
  await expect(page.locator('.item-card')).toHaveCount(10)
  await page.getByLabel('Rows per page').selectOption('5')
  await expect(page.locator('.item-card')).toHaveCount(5)
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(page.getByText('Page 2 of 3')).toBeVisible()
  await page.getByLabel('Filter by category').selectOption('Research')
  await expect(page.getByText('Page 1 of 2')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await page.getByRole('link', { name: 'New item' }).click()
  await page.getByLabel('Name', { exact: true }).fill('Mobile test record')
  await page.getByLabel('Description', { exact: true }).fill('Created, edited, completed and deleted at this viewport.')
  await page.getByLabel('Category', { exact: true }).selectOption('Support')
  await page.getByLabel('Owner', { exact: true }).fill('Mobile team')
  await page.getByLabel('Due date', { exact: true }).fill('2026-12-01')
  await noOverflow(page)
  await page.getByRole('button', { name: 'Create item', exact: true }).click()
  await expect(page.getByText('Item created.', { exact: false })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Search items' }).fill('Mobile test record')
  await page.locator('.item-card-link').click()
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Mobile test record')
  await page.getByLabel('Name', { exact: true }).fill('Mobile edited record')
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(page.getByText('Changes saved.', { exact: false })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Search items' }).fill('Mobile edited record')
  await page.locator('.item-card-link').click()
  await page.getByRole('button', { name: 'Mark complete' }).click()
  await expect(page.getByRole('button', { name: 'Completed', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Delete item', exact: true }).click()
  await page.getByRole('button', { name: 'Yes, delete item' }).click()
  await expect(page.getByText('Item deleted.', { exact: false })).toBeVisible()
  await noOverflow(page)
})

test('dashboard links and authentication validation work at this size', async ({ page }) => {
  await page.goto('/#/dashboard')
  await expect(page.getByRole('group', { name: 'Total items', exact: true })).toBeVisible()
  await page.getByRole('link', { name: /^Research/ }).click()
  await expect(page.getByLabel('Filter by category')).toHaveValue('Research')
  await page.goto('/#/login')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Enter a valid email address.')
  await page.goto('/#/signup')
  await page.getByLabel('Email', { exact: true }).fill('mobile@example.com')
  await page.getByLabel('Password', { exact: true }).fill('password123')
  await page.getByLabel('Confirm password').fill('different')
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Passwords do not match.')
  await noOverflow(page)
})

test('rotation preserves unsaved edits and layout stays usable', async ({ page }) => {
  await page.goto('/#/items/new')
  await page.getByLabel('Name', { exact: true }).fill('Unsaved across rotation')
  const size = page.viewportSize()
  await page.setViewportSize({ width: size.height, height: size.width })
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Unsaved across rotation')
  await noOverflow(page)
  await touchTargets(page)
})

test('saved data and the offline recovery page remain usable without a connection', async ({ page, context }) => {
  await page.goto('/#/items/1')
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue(records[0].name)
  await expect(page.locator('.item-card').first()).toBeVisible()
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByText(/Showing cached data/)).toHaveCount(2)
  await noOverflow(page)
  await touchTargets(page)
  await page.goto('/offline')
  await expect(page.getByRole('heading', { name: 'You’re offline.' })).toBeVisible()
  await expect(page.getByText(/Offline — Endterm Project is unreachable/)).toBeVisible()
  await noOverflow(page)
  await touchTargets(page)
  await page.getByRole('button', { name: 'Retry Connection' }).click()
  await expect(page.getByText(/Still unable to connect/)).toBeVisible()
  await context.setOffline(false)
  await expect(page.getByText('Online — connection restored')).toBeVisible()
  await page.getByRole('button', { name: 'Retry Connection' }).click()
  await expect(page.getByRole('heading', { name: 'A little order. A clearer view.' })).toBeVisible()
})
