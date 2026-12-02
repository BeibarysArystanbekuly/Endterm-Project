import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AuthContext } from '../src/context/AuthContext.js'
import BasketsProvider from '../src/context/BasketsProvider.jsx'
import { useBaskets } from '../src/hooks/useBaskets.js'
import { listBaskets } from '../src/services/baskets.js'
vi.mock('../src/services/baskets.js', () => ({ listBaskets: vi.fn(), basketError: (error) => error.message }))
afterEach(() => { cleanup(); vi.resetAllMocks() })
function Consumer() {
  const { baskets, status } = useBaskets()
  return <p>{status}:{baskets.map((basket) => basket.name).join(',')}</p>
}
function Tree({ uid }) {
  return <AuthContext.Provider value={{ user: uid ? { uid } : null, initializing: false }}><BasketsProvider><Consumer /></BasketsProvider></AuthContext.Provider>
}
it('clears private data on account change and ignores older account responses', async () => {
  let finishA, finishB
  listBaskets.mockImplementationOnce(() => new Promise((resolve) => { finishA = resolve }))
    .mockImplementationOnce(() => new Promise((resolve) => { finishB = resolve }))
  const view = render(<Tree uid="a" />)
  view.rerender(<Tree uid="b" />)
  await act(async () => finishB([{ name: 'B private basket' }]))
  await waitFor(() => expect(screen.getByText('success:B private basket')).toBeTruthy())
  await act(async () => finishA([{ name: 'A private basket' }]))
  expect(screen.queryByText(/A private basket/)).toBeNull()
  view.rerender(<Tree uid={null} />)
  expect(screen.queryByText(/B private basket/)).toBeNull()
  await waitFor(() => expect(screen.getByText('idle:')).toBeTruthy())
})
it('surfaces persistence failures without showing data from another account', async () => {
  listBaskets.mockResolvedValueOnce([{ name: 'A secret' }]).mockRejectedValueOnce(new Error('Unavailable'))
  const view = render(<Tree uid="a" />)
  await screen.findByText('success:A secret')
  view.rerender(<Tree uid="b" />)
  expect(screen.queryByText(/A secret/)).toBeNull()
  await screen.findByText('error:')
})
