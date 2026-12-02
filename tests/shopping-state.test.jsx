import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AuthContext } from '../src/context/AuthContext.js'
import useShoppingRecord from '../src/hooks/useShoppingRecord.js'
import { listPurchases } from '../src/services/shopping.js'
vi.mock('../src/services/shopping.js', () => ({ listPurchases: vi.fn(), getPurchase: vi.fn(), getShoppingPlan: vi.fn() }))
vi.mock('../src/services/baskets.js', () => ({ basketError: (error) => error.message }))
afterEach(() => { cleanup(); vi.resetAllMocks() })
function History() {
  const { status, data } = useShoppingRecord('history')
  return <p>{status}:{data?.map((record) => record.name).join(',')}</p>
}
function Tree({ uid }) { return <AuthContext.Provider value={{ user: uid ? { uid } : null }}><History /></AuthContext.Provider> }
it('ignores purchase history returned for a previously signed-in account', async () => {
  let finishA, finishB
  listPurchases.mockImplementationOnce(() => new Promise((resolve) => { finishA = resolve })).mockImplementationOnce(() => new Promise((resolve) => { finishB = resolve }))
  const view = render(<Tree uid="a" />)
  view.rerender(<Tree uid="b" />)
  await act(async () => finishB([{ name: 'B private purchases' }]))
  expect(screen.getByText('success:B private purchases')).toBeTruthy()
  await act(async () => finishA([{ name: 'A private purchases' }]))
  expect(screen.queryByText(/A private purchases/)).toBeNull()
  view.rerender(<Tree uid={null} />)
  expect(screen.queryByText(/B private purchases/)).toBeNull()
})
it('clears the previous history view while a new account request is pending', async () => {
  listPurchases.mockResolvedValueOnce([{ name: 'A private purchases' }]).mockImplementationOnce(() => new Promise(() => {}))
  const view = render(<Tree uid="a" />)
  await screen.findByText('success:A private purchases')
  view.rerender(<Tree uid="b" />)
  expect(screen.queryByText(/A private purchases/)).toBeNull()
  expect(screen.getByText('loading:')).toBeTruthy()
})
