import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.resetModules()
})

it('shows a waiting update, activates only on click, and permits retry after a timeout', async () => {
  vi.useFakeTimers()
  vi.stubEnv('PROD', true)
  const waiting = { postMessage: vi.fn() }
  const registration = Object.assign(new EventTarget(), {
    waiting, installing: null, update: vi.fn().mockResolvedValue(undefined),
  })
  const workers = Object.assign(new EventTarget(), {
    controller: {}, register: vi.fn().mockResolvedValue(registration),
  })
  vi.stubGlobal('navigator', { serviceWorker: workers, onLine: true })
  const pwa = await import('../src/services/pwa.js')
  const { default: UpdateNotification } = await import('../src/components/UpdateNotification.jsx')
  render(<UpdateNotification />)
  expect(screen.queryByRole('button')).toBeNull()
  await act(() => pwa.registerServiceWorker())
  expect(workers.register).toHaveBeenCalledWith('/sw.js', { scope: '/', updateViaCache: 'none' })
  expect(screen.getByText(/new version of Endterm Project/)).toBeTruthy()
  expect(waiting.postMessage).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Update now' }))
  expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
  expect(screen.getByRole('button', { name: 'Updating…' }).disabled).toBe(true)
  act(() => vi.advanceTimersByTime(15000))
  expect(screen.getByText(/taking longer than expected/)).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Update now' }).disabled).toBe(false)
})

it('detects a newly installed worker and reloads controlled tabs only once on activation', async () => {
  vi.useFakeTimers()
  vi.stubEnv('PROD', true)
  const reload = vi.fn()
  const windowEvents = new EventTarget()
  vi.stubGlobal('window', {
    location: { reload }, addEventListener: windowEvents.addEventListener.bind(windowEvents),
  })
  const installing = Object.assign(new EventTarget(), { state: 'installing' })
  const registration = Object.assign(new EventTarget(), {
    waiting: null, installing: null, update: vi.fn().mockResolvedValue(undefined),
  })
  const workers = Object.assign(new EventTarget(), {
    controller: {}, register: vi.fn().mockResolvedValue(registration),
  })
  vi.stubGlobal('navigator', { serviceWorker: workers, onLine: true })
  const pwa = await import('../src/services/pwa.js')
  await pwa.registerServiceWorker()
  registration.installing = installing
  registration.dispatchEvent(new Event('updatefound'))
  registration.waiting = { postMessage: vi.fn() }
  installing.state = 'installed'
  installing.dispatchEvent(new Event('statechange'))
  expect(pwa.getUpdateSnapshot().waiting).toBe(registration.waiting)
  expect(reload).not.toHaveBeenCalled()
  workers.dispatchEvent(new Event('controllerchange'))
  workers.dispatchEvent(new Event('controllerchange'))
  expect(reload).toHaveBeenCalledTimes(1)
})

it('does not reload on first installation and checks again when reconnecting', async () => {
  vi.useFakeTimers()
  vi.stubEnv('PROD', true)
  const reload = vi.fn()
  const windowEvents = new EventTarget()
  vi.stubGlobal('window', {
    location: { reload }, addEventListener: windowEvents.addEventListener.bind(windowEvents),
  })
  const registration = Object.assign(new EventTarget(), {
    waiting: null, installing: null, update: vi.fn().mockResolvedValue(undefined),
  })
  const workers = Object.assign(new EventTarget(), {
    controller: null, register: vi.fn().mockResolvedValue(registration),
  })
  vi.stubGlobal('navigator', { serviceWorker: workers, onLine: true })
  const pwa = await import('../src/services/pwa.js')
  await pwa.registerServiceWorker()
  workers.controller = {}
  workers.dispatchEvent(new Event('controllerchange'))
  expect(reload).not.toHaveBeenCalled()
  windowEvents.dispatchEvent(new Event('online'))
  expect(registration.update).toHaveBeenCalledTimes(1)
  workers.dispatchEvent(new Event('controllerchange'))
  expect(reload).toHaveBeenCalledTimes(1)
})
