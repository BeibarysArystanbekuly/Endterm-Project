import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { HashRouter } from 'react-router'
import App from '../src/App.jsx'
import { AuthContext } from '../src/context/AuthContext.js'
import { shoppingDashboard, dashboardSelection } from '../src/services/shoppingDashboard.js'
import { listBaskets } from '../src/services/baskets.js'
import { listPurchases } from '../src/services/shopping.js'

vi.mock('../src/services/baskets.js', () => ({ listBaskets: vi.fn(), basketError: (error) => error.message }))
vi.mock('../src/services/shopping.js', () => ({ listPurchases: vi.fn(), getPurchase: vi.fn(), getShoppingPlan: vi.fn() }))
const now = new Date()
const isoDay = (offset) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset)).toISOString()
const line = (storeId, category, amountMinor, quantity) => ({ storeId, storeName: storeId.toUpperCase(), category, lineTotalMinor: amountMinor, quantity })
function purchase(id, offset, lines, travelMinor, savingsMinor) {
  return { id, purchasedAt: { toDate: () => new Date(isoDay(offset)) }, snapshot: { basketName: `Trip ${id}`, storeIds: [...new Set(lines.map((item) => item.storeId))], storeNames: [...new Set(lines.map((item) => item.storeName))], lines, travelMinor, totalMinor: lines.reduce((sum, item) => sum + item.lineTotalMinor, 0) + travelMinor, savingsMinor } }
}
const purchases = [
  purchase('recent', 0, [line('a', 'Dairy', 10001, 2), line('b', 'Snacks', 20002, 3)], 1500, 200),
  purchase('week-boundary', -6, [line('a', 'Dairy', 4000, 1)], 500, -100),
  purchase('old', -30, [line('b', 'Snacks', 6000, 2)], 0, null),
]
const baskets = [{ status: 'draft' }, { status: 'purchased' }, {}]
const all = { period: 'all', store: '' }
const summary = (selection = all, records = purchases) => shoppingDashboard(baskets, records, selection, now)
function tree(uid = 'member') { return <AuthContext.Provider value={{ user: uid ? { uid, email: `${uid}@example.com` } : null, initializing: false, clearError() {} }}><HashRouter><App /></HashRouter></AuthContext.Provider> }
function open(path = '/dashboard', uid = 'member') { window.history.replaceState(null, '', `/#${path}`); return render(tree(uid)) }
function metric(label) { return within(screen.getByRole('group', { name: label, exact: true })).getAllByRole('definition')[0].textContent }

beforeEach(() => { vi.resetAllMocks(); listBaskets.mockResolvedValue(baskets); listPurchases.mockResolvedValue(purchases) })
afterEach(cleanup)

it('aggregates all purchase snapshots with integer money and separate travel', () => {
  const result = summary()
  expect(result.statistics).toEqual({ trips: 3, totalMinor: 42003, travelMinor: 2000, packages: 8, savingsMinor: 100, baselineCount: 2, draftBaskets: 2 })
  expect(result.byStore.map((store) => [store.id, store.amountMinor, store.packages])).toEqual([['b', 26002, 5], ['a', 14001, 3]])
  expect(result.byCategory.map((category) => [category.name, category.amountMinor])).toEqual([['Snacks', 26002], ['Dairy', 14001]])
  expect(result.byStore.reduce((sum, store) => sum + store.amountMinor, 0)).toBe(result.statistics.totalMinor - result.statistics.travelMinor)
})
it('uses inclusive UTC calendar dates and excludes future or invalid timestamps', () => {
  const extra = [purchase('future', 1, [], 10, null), { ...purchases[0], purchasedAt: null }]
  const result = summary({ ...all, period: '7' }, [...purchases, ...extra])
  expect(result.records.map((record) => record.id)).toEqual(['recent', 'week-boundary'])
  expect(result.statistics.totalMinor).toBe(36003)
  expect(result.statistics.draftBaskets).toBe(2)
})
it('filters whole trips visiting a store without losing other store costs', () => {
  const result = summary({ period: '7', store: 'b' })
  expect(result.statistics.trips).toBe(1)
  expect(result.statistics.totalMinor).toBe(31503)
  expect(result.byStore.map((store) => store.id)).toEqual(['b', 'a'])
  expect(result.stores).toEqual([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }])
})
it('distinguishes zero savings from an unavailable baseline and handles empty selections', () => {
  expect(summary(all, [purchase('zero', 0, [], 0, 0)]).statistics.savingsMinor).toBe(0)
  expect(summary(all, [purchases[2]]).statistics.savingsMinor).toBeNull()
  expect(summary({ ...all, store: 'unknown' }).statistics).toMatchObject({ trips: 0, totalMinor: 0, packages: 0, savingsMinor: null })
  expect(dashboardSelection(new URLSearchParams('period=garbage&store=a'))).toEqual({ period: 'all', store: 'a' })
})
it('renders six calculated statistics and two linked breakdowns', async () => {
  open()
  await screen.findByRole('heading', { name: 'Shopping dashboard' })
  await waitFor(() => expect(screen.getAllByRole('group')).toHaveLength(6))
  expect(metric('Recorded trips')).toBe('3')
  expect(metric('Packages purchased')).toBe('8')
  expect(metric('Current draft baskets')).toBe('2')
  const category = within(screen.getByRole('region', { name: 'Product cost by category' }))
  expect(category.getByRole('link', { name: /^Snacks/ }).getAttribute('href')).toContain('/products?category=Snacks')
  expect(screen.getByRole('link', { name: /^Trip recent/ }).getAttribute('href')).toBe('#/purchases/recent')
})
it('keeps URL filters through refresh, Back and Forward without refetching private data', async () => {
  const view = open('/dashboard?period=7')
  await waitFor(() => expect(metric('Recorded trips')).toBe('2'))
  fireEvent.change(screen.getByLabelText('Trips visiting store'), { target: { value: 'b' } })
  await waitFor(() => expect(metric('Recorded trips')).toBe('1'))
  expect(window.location.hash).toBe('#/dashboard?period=7&store=b')
  expect(listPurchases).toHaveBeenCalledTimes(1)
  await act(async () => window.history.back())
  await waitFor(() => expect(metric('Recorded trips')).toBe('2'))
  await act(async () => window.history.forward())
  await waitFor(() => expect(metric('Recorded trips')).toBe('1'))
  view.unmount(); render(tree())
  await waitFor(() => expect(metric('Recorded trips')).toBe('1'))
  expect(screen.getByLabelText('Purchase period').value).toBe('7')
  expect(screen.getByLabelText('Trips visiting store').value).toBe('b')
})
it('refreshes current data and recovers from private API failures without showing zero statistics', async () => {
  listPurchases.mockRejectedValueOnce(new Error('Reconnect to load history'))
  open()
  await screen.findByRole('alert')
  expect(screen.queryByRole('group', { name: 'Recorded trips' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await waitFor(() => expect(metric('Recorded trips')).toBe('3'))
  listPurchases.mockResolvedValue([purchases[0]])
  fireEvent.click(screen.getByRole('button', { name: 'Refresh statistics' }))
  await waitFor(() => expect(metric('Recorded trips')).toBe('1'))
})
it('shows empty results with a shopping workflow link', async () => {
  listPurchases.mockResolvedValue([])
  open()
  await screen.findByRole('heading', { name: 'No purchases in this selection' })
  expect(metric('Recorded trips')).toBe('0')
  expect(screen.getByRole('link', { name: 'Open my baskets' }).getAttribute('href')).toBe('#/baskets')
})
it('redirects guests and removes private statistics on logout', async () => {
  const view = open()
  await waitFor(() => expect(metric('Recorded trips')).toBe('3'))
  view.rerender(tree(null))
  await screen.findByRole('heading', { name: 'Login', exact: true })
  expect(screen.queryByRole('group', { name: 'Recorded trips' })).toBeNull()
})
it('hides the previous dashboard during account changes and ignores late history', async () => {
  let finish
  listPurchases.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve })).mockResolvedValueOnce([])
  const view = open()
  await screen.findByText('Loading shopping statistics…')
  view.rerender(tree('second'))
  await screen.findByRole('heading', { name: 'No purchases in this selection' })
  await act(async () => finish(purchases))
  expect(metric('Recorded trips')).toBe('0')
})
