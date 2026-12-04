import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.resetModules()
})

const success = () => ({ ok: true, json: async () => ({ app: 'endterm-project', status: 'ok' }) })

it('detects an unreachable server when navigator reports online and restores connectivity after a real probe', async () => {
  const fetcher = vi.fn().mockRejectedValue(new Error('No internet'))
  vi.stubGlobal('fetch', fetcher)
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  const connection = await import('../src/services/connection.js')
  const { default: Indicator } = await import('../src/components/ConnectionIndicator.jsx')
  render(<MemoryRouter><Indicator /></MemoryRouter>)
  await screen.findByRole('button', { name: 'Retry Connection' })
  expect(screen.getByText(/BasketWise is unreachable/)).toBeTruthy()
  const [url, options] = fetcher.mock.calls[0]
  expect(url.pathname).toBe('/connection-check.json')
  expect(options).toMatchObject({ cache: 'no-store', credentials: 'omit' })
  const restored = vi.fn()
  window.addEventListener('endterm-project:reconnected', restored, { once: true })
  fetcher.mockResolvedValue(success())
  fireEvent.click(screen.getByRole('button', { name: 'Retry Connection' }))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Retry Connection' })).toBeNull())
  expect(screen.queryByText('Online')).toBeNull()
  expect(restored).toHaveBeenCalledTimes(1)
  expect(connection.getConnectionSnapshot().status).toBe('online')
})

it('rejects captive portal HTML and unexpected JSON instead of trusting HTTP 200', async () => {
  const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ login: 'required' }) })
  vi.stubGlobal('fetch', fetcher)
  const { checkConnection, getConnectionSnapshot } = await import('../src/services/connection.js')
  expect(await checkConnection()).toBe(false)
  expect(getConnectionSnapshot().status).toBe('offline')
  fetcher.mockResolvedValue({ ok: true, json: async () => { throw new Error('HTML') } })
  expect(await checkConnection()).toBe(false)
})

it('a real successful request overrides a false browser offline hint', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(success()))
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const { checkConnection, isOffline } = await import('../src/services/connection.js')
  expect(isOffline()).toBe(true)
  expect(await checkConnection()).toBe(true)
  expect(isOffline()).toBe(false)
})

it('times out a stalled check and allows another retry', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn((url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('Timeout')))
  })))
  const { checkConnection, getConnectionSnapshot } = await import('../src/services/connection.js')
  const check = checkConnection()
  await vi.advanceTimersByTimeAsync(5000)
  expect(await check).toBe(false)
  expect(getConnectionSnapshot()).toMatchObject({ status: 'offline', checking: false })
  fetch.mockResolvedValue(success())
  expect(await checkConnection()).toBe(true)
})

it('offline signals supersede old probes and online events verify recovery', async () => {
  let resolve
  const fetcher = vi.fn().mockReturnValue(new Promise((yes) => { resolve = yes }))
  vi.stubGlobal('fetch', fetcher)
  const connection = await import('../src/services/connection.js')
  const stop = connection.subscribeToConnection(() => {})
  await Promise.resolve()
  window.dispatchEvent(new Event('offline'))
  resolve(success())
  await Promise.resolve()
  await Promise.resolve()
  expect(connection.getConnectionSnapshot().status).toBe('offline')
  fetcher.mockResolvedValue(success())
  window.dispatchEvent(new Event('online'))
  await waitFor(() => expect(connection.getConnectionSnapshot().status).toBe('online'))
  stop()
})

it('the offline route has a working Retry Connection action and returns to an internal route', async () => {
  const fetcher = vi.fn().mockRejectedValue(new Error('No network'))
  vi.stubGlobal('fetch', fetcher)
  const { default: OfflinePage } = await import('../src/pages/OfflinePage.jsx')
  render(<MemoryRouter initialEntries={['/offline?returnTo=%2Fitems']}><Routes>
    <Route path="offline" element={<OfflinePage />} />
    <Route path="items" element={<h1>Collection restored</h1>} />
  </Routes></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: 'Retry Connection' }))
  await screen.findByText(/Still unable to reach/)
  fetcher.mockResolvedValue(success())
  fireEvent.click(screen.getByRole('button', { name: 'Retry Connection' }))
  await screen.findByRole('heading', { name: 'Collection restored' })
})

it('a route rendering failure displays the offline recovery page and navigation can recover', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const { default: Boundary } = await import('../src/components/NavigationBoundary.jsx')
  function FailedRoute() { throw new Error('Failed to fetch dynamically imported module') }
  const view = render(<MemoryRouter><Boundary resetKey="/failed"><FailedRoute /></Boundary></MemoryRouter>)
  await screen.findByRole('heading', { name: 'This page couldn’t load.' })
  await act(async () => view.rerender(<MemoryRouter><Boundary resetKey="/working"><h1>Saved page</h1></Boundary></MemoryRouter>))
  expect(screen.getByRole('heading', { name: 'Saved page' })).toBeTruthy()
})
