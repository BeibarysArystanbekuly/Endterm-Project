import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { getItem, getItemsList, invalidateItemsCache, updateItem } from '../src/services/service.js'
import { clearOfflineData, OFFLINE_DATA_KEY, OFFLINE_DATA_LIMIT, OFFLINE_DATA_TTL } from '../src/services/offlineData.js'
import { DATA_KEY } from '../src/api/settings.js'
import ItemsPage from '../src/pages/ItemsPage.jsx'
import ItemDetailsPage from '../src/pages/ItemDetailsPage.jsx'

const api = vi.hoisted(() => ({ getItem: vi.fn(), getItemsList: vi.fn(), updateItem: vi.fn() }))
vi.mock('../src/api/fakeApi.js', () => api)
const item = { id: 1, name: 'Saved item', description: 'A saved detail', status: 'Planned' }
const list = { data: [item], total: 1, totalPages: 1, page: 1, limit: 10 }
let online

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  localStorage.setItem(DATA_KEY, JSON.stringify([item]))
  invalidateItemsCache()
  online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  api.getItem.mockResolvedValue(item)
  api.getItemsList.mockResolvedValue(list)
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('persists list and detail snapshots and uses them after a module reload offline', async () => {
  await getItemsList()
  await getItem(1)
  online.mockReturnValue(false)
  vi.resetModules()
  const freshService = await import('../src/services/service.js')
  expect(await freshService.getItemsList()).toMatchObject({ data: [item], cacheInfo: { source: 'offline' } })
  expect(await freshService.getItem(1)).toMatchObject({ name: item.name, cacheInfo: { source: 'offline' } })
  expect(api.getItem).toHaveBeenCalledTimes(1)
  expect(api.getItemsList).toHaveBeenCalledTimes(1)
})

it('shows cached-data notices in both the list and detail view', async () => {
  await getItemsList()
  await getItem(1)
  online.mockReturnValue(false)
  render(<MemoryRouter initialEntries={['/items/1']}><Routes>
    <Route path="items" element={<ItemsPage />}><Route path=":id" element={<ItemDetailsPage />} /></Route>
  </Routes></MemoryRouter>)
  expect(await screen.findAllByText(/Showing cached data/)).toHaveLength(2)
  expect(screen.getByDisplayValue(item.name)).toBeTruthy()
})

it('falls back on transient failures but fetches fresh data on the next read', async () => {
  await getItemsList()
  api.getItemsList.mockRejectedValueOnce(new Error('Network failed'))
  expect(await getItemsList('', { force: true })).toMatchObject({ cacheInfo: { source: 'offline' } })
  api.getItemsList.mockResolvedValue({ ...list, total: 2 })
  const refreshed = await getItemsList()
  expect(refreshed.total).toBe(2)
  expect(refreshed.cacheInfo).toBeUndefined()
})

it('does not return removed, unauthorized, or expired records from snapshots', async () => {
  for (const status of [401, 403]) {
    await getItem(1)
    api.getItem.mockRejectedValueOnce(Object.assign(new Error('Denied'), { status }))
    await expect(getItem(1)).rejects.toMatchObject({ status })
  }
  await getItem(1)
  api.getItem.mockRejectedValueOnce(Object.assign(new Error('Missing'), { status: 404 }))
  await expect(getItem(1)).rejects.toMatchObject({ status: 404 })
  online.mockReturnValue(false)
  await expect(getItem(1)).rejects.toThrow(/hasn't been saved/)
  online.mockReturnValue(true)
  await getItem(1)
  const now = Date.now()
  vi.spyOn(Date, 'now').mockReturnValue(now + OFFLINE_DATA_TTL + 1)
  online.mockReturnValue(false)
  await expect(getItem(1)).rejects.toThrow(/hasn't been saved/)
})

it('invalidates snapshots after mutations and when another tab changes the collection', async () => {
  await getItem(1)
  await updateItem(1, { name: 'Updated' })
  expect(localStorage.getItem(OFFLINE_DATA_KEY)).toBeNull()
  await getItem(1)
  localStorage.setItem(DATA_KEY, JSON.stringify([{ ...item, name: 'Other tab' }]))
  online.mockReturnValue(false)
  await expect(getItem(1)).rejects.toThrow(/hasn't been saved/)
})

it('bounds persistent snapshots and tolerates corrupted or unavailable storage', async () => {
  for (let id = 1; id <= OFFLINE_DATA_LIMIT + 5; id++) await getItem(id)
  expect(JSON.parse(localStorage.getItem(OFFLINE_DATA_KEY))).toHaveLength(OFFLINE_DATA_LIMIT)
  localStorage.setItem(OFFLINE_DATA_KEY, '{broken')
  online.mockReturnValue(false)
  await expect(getItem(1)).rejects.toThrow(/hasn't been saved/)
  localStorage.setItem(OFFLINE_DATA_KEY, JSON.stringify([{ key: 'item:1', savedAt: Date.now(), revision: localStorage.getItem(DATA_KEY), value: { token: 'invalid' } }]))
  await expect(getItem(1)).rejects.toThrow(/hasn't been saved/)
  online.mockReturnValue(true)
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Quota') })
  expect(await getItem(1)).toEqual(item)
  clearOfflineData()
})

function renderDetails() {
  return render(<MemoryRouter initialEntries={['/items/1']}><Routes>
    <Route path="items" element={<ItemsPage />}><Route path=":id" element={<ItemDetailsPage />} /></Route>
  </Routes></MemoryRouter>)
}

it('shows offline recovery for an uncached detail while keeping the saved list available', async () => {
  await getItemsList()
  online.mockReturnValue(false)
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Offline')))
  renderDetails()
  await screen.findByRole('heading', { name: 'You’re offline.' })
  expect(screen.getByText(/Showing cached data/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Retry Connection' }))
  await screen.findByText(/Still unable to reach Endterm Project/)
  expect(screen.getByRole('link', { name: /^Saved item A saved detail/ })).toBeTruthy()
})

it('refreshes saved list and unchanged details automatically after reconnection', async () => {
  await getItemsList()
  await getItem(1)
  online.mockReturnValue(false)
  renderDetails()
  await screen.findByDisplayValue(item.name)
  online.mockReturnValue(true)
  api.getItem.mockResolvedValue({ ...item, name: 'Latest detail' })
  act(() => window.dispatchEvent(new Event('endterm-project:reconnected')))
  await screen.findByDisplayValue('Latest detail')
  await waitFor(() => expect(screen.queryAllByText(/Showing cached data/)).toHaveLength(0))
  expect(api.getItemsList).toHaveBeenCalledTimes(2)
})

it('reconnection refreshes the list without overwriting unsaved detail edits', async () => {
  await getItemsList()
  await getItem(1)
  online.mockReturnValue(false)
  renderDetails()
  const input = await screen.findByDisplayValue(item.name)
  fireEvent.change(input, { target: { value: 'Unfinished edit' } })
  online.mockReturnValue(true)
  act(() => window.dispatchEvent(new Event('endterm-project:reconnected')))
  await waitFor(() => expect(api.getItemsList).toHaveBeenCalledTimes(2))
  expect(input.value).toBe('Unfinished edit')
  expect(api.getItem).toHaveBeenCalledTimes(1)
})
