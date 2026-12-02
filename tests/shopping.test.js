import { describe, expect, it } from 'vitest'
import { compareBasket, moneyMinor, planSnapshot } from '../src/services/shoppingModel.js'
import { changeBasket } from '../src/services/basketModel.js'

const basket = { name: 'Groceries', budget: 20, items: [
  { productId: '12345678', name: 'Milk', brand: 'Dairy', category: 'Milk', packageLabel: '1 L', quantity: 1 },
  { productId: '23456789', name: 'Rice', brand: 'Grain', category: 'Rice', packageLabel: '500 g', quantity: 1 },
] }
const stores = [{ id: 'a', name: 'Store A' }, { id: 'b', name: 'Store B' }]
const offer = (productId, storeId, amount, overrides = {}) => ({ id: `${productId}-${storeId}`, productId, storeId, amount, currency: 'KZT', observedAt: '2026-12-01', source: 'demo', ...overrides })
const book = { stores, products: [], prices: [offer('12345678', 'a', 1), offer('23456789', 'a', 10), offer('12345678', 'b', 10), offer('23456789', 'b', 1)] }
const settings = { asOf: '2026-12-02', travelPerStore: '0', maxAgeDays: 30 }

describe('basket shopping calculations', () => {
  it('uses exact integer minor units and rejects unsupported precision and negative money', () => {
    expect(moneyMinor('0.10') + moneyMinor('0.20')).toBe(30)
    expect(moneyMinor('1.05')).toBe(105)
    expect(() => moneyMinor('-1')).toThrow('non-negative')
    expect(() => moneyMinor('1.001')).toThrow('two decimal')
  })
  it('finds the cheapest split allocation and computes budget and baseline savings', () => {
    const result = compareBasket(basket, book, settings)
    const split = result.options.find((option) => option.optionId === 'split')
    expect(result.bestId).toBe('split')
    expect(split).toMatchObject({ subtotalMinor: 200, totalMinor: 200, savingsMinor: 900, budgetRemainingMinor: 1800 })
    expect(split.lines.map((line) => line.storeId)).toEqual(['a', 'b'])
  })
  it('includes travel per visited store so the cheapest trip may use a single store', () => {
    const result = compareBasket(basket, book, { ...settings, travelPerStore: '10' })
    expect(result.bestId).toBe('single:a')
    expect(result.options.find((option) => option.optionId === 'split').totalMinor).toBe(2200)
    expect(result.options.find((option) => option.optionId === 'single:a').totalMinor).toBe(2100)
  })
  it('checks store subsets rather than assigning each product greedily with a travel penalty afterward', () => {
    const third = { id: 'c', name: 'Store C' }
    const result = compareBasket(basket, { ...book, stores: [...stores, third], prices: [...book.prices, offer('12345678', 'c', 1.5), offer('23456789', 'c', 1.5)] }, { ...settings, travelPerStore: '2' })
    expect(result.bestId).toBe('single:c')
    expect(result.options.find((option) => option.optionId === 'single:c').totalMinor).toBe(500)
  })
  it('multiplies package quantities and reports over-budget plans', () => {
    const result = compareBasket({ ...basket, budget: 1, items: basket.items.map((item) => ({ ...item, quantity: 3 })) }, book, settings)
    const split = result.options.find((option) => option.optionId === 'split')
    expect(split.subtotalMinor).toBe(600)
    expect(split.budgetRemainingMinor).toBe(-500)
  })
  it('never ranks partial store baskets as complete or allows saving missing-price plans', () => {
    const result = compareBasket(basket, { ...book, prices: [book.prices[0]] }, settings)
    expect(result.bestId).toBeNull()
    expect(result.options.every((option) => option.totalMinor === null)).toBe(true)
    expect(result.options[0].missing[0].name).toBe('Rice')
    expect(() => planSnapshot(result.options[0])).toThrow('Every basket item')
  })
  it('can build a complete split with no complete single-store baseline', () => {
    const result = compareBasket(basket, { ...book, prices: [book.prices[0], book.prices[3]] }, settings)
    expect(result.bestId).toBe('split')
    expect(result.baselineMinor).toBeNull()
    expect(result.options.find((option) => option.optionId === 'split').savingsMinor).toBeNull()
  })
  it('uses the latest observation for a store instead of an older cheaper price', () => {
    const newer = offer('12345678', 'a', 7, { id: 'newer', observedAt: '2026-12-02' })
    const result = compareBasket(basket, { ...book, prices: [...book.prices, newer] }, settings)
    expect(result.options.find((option) => option.optionId === 'single:a').lines[0].packagePriceMinor).toBe(700)
  })
  it('excludes future, expired and different-currency observations', () => {
    const prices = book.prices.map((price, index) => ({ ...price, observedAt: index === 0 ? '2026-12-03' : '2020-01-01', currency: index === 3 ? 'USD' : 'KZT' }))
    const result = compareBasket(basket, { ...book, prices }, settings)
    expect(result.bestId).toBeNull()
    expect(result.options.every((option) => option.coveredCount === 0)).toBe(true)
  })
  it('keeps missing package measurements explicit and snapshots the calculation independently', () => {
    const option = compareBasket(basket, book, settings).options.find((value) => value.optionId === 'split')
    const snapshot = planSnapshot(option)
    expect(snapshot.lines[0].packageQuantity).toBeNull()
    expect(snapshot.fingerprint).toBeUndefined()
    expect(snapshot.lines[0].source).toBe('demo')
  })
  it('blocks editing purchased baskets and rejects empty comparisons', () => {
    expect(() => changeBasket({ ...basket, status: 'purchased' }, { type: 'remove', productId: '12345678' })).toThrow('purchased')
    expect(() => compareBasket({ ...basket, items: [] }, book, settings)).toThrow('at least one')
  })
})
