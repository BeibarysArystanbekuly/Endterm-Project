import { beforeEach, expect, it, vi } from 'vitest'
import { confirmPurchase, saveShoppingPlan } from '../src/services/shopping.js'
import { getDoc, runTransaction } from 'firebase/firestore/lite'

vi.mock('firebase/firestore/lite', () => ({
  doc: (collection, id) => ({ id, firestore: {} }), getDoc: vi.fn(), getDocs: vi.fn(),
  orderBy: vi.fn(), query: vi.fn(), runTransaction: vi.fn(), serverTimestamp: vi.fn(),
}))
vi.mock('../src/services/baskets.js', () => ({ basketReference: () => ({ firestore: {} }), userCollection: () => ({}) }))
vi.mock('../src/api/priceApi.js', () => ({ getPriceBook: vi.fn() }))
beforeEach(() => { vi.resetAllMocks() })

it('recognizes the purchase committed by a competing confirmation after a permission error', async () => {
  runTransaction.mockRejectedValue({ code: 'permission-denied' })
  getDoc.mockResolvedValue({ exists: () => true, data: () => ({ basketId: 'basket-1', planId: 'plan-1' }) })
  await expect(confirmPurchase('user', 'basket-1', 'plan-1')).resolves.toBe('plan-1')
  expect(getDoc).toHaveBeenCalledTimes(1)
  expect(getDoc.mock.calls[0][0].id).toBe('plan-1')
})
it('preserves a permission failure when no matching purchase exists', async () => {
  const failure = { code: 'permission-denied' }
  runTransaction.mockRejectedValue(failure)
  getDoc.mockResolvedValue({ exists: () => false })
  await expect(confirmPurchase('user', 'basket-1', 'plan-1')).rejects.toBe(failure)
  getDoc.mockResolvedValue({ exists: () => true, data: () => ({ basketId: 'another', planId: 'plan-1' }) })
  await expect(confirmPurchase('user', 'basket-1', 'plan-1')).rejects.toBe(failure)
})
it('does not hide validation errors behind an existing historical purchase', async () => {
  const failure = new Error('This shopping plan is out of date.')
  runTransaction.mockRejectedValue(failure)
  await expect(confirmPurchase('user', 'basket-1', 'plan-1')).rejects.toBe(failure)
  expect(getDoc).not.toHaveBeenCalled()
})
it('resolves an ambiguous save by checking its deterministic plan document', async () => {
  runTransaction.mockRejectedValue({ code: 'unavailable' })
  getDoc.mockResolvedValue({ exists: () => true, data: () => ({ basketId: 'basket-1' }) })
  await expect(saveShoppingPlan('user', 'basket-1', {}, 'plan-1')).resolves.toBe('plan-1')
})
