import { beforeEach, describe, expect, it } from 'vitest'
import { basketFields, basketProduct, changeBasket, decodeBasket, packageCount } from '../src/services/basketModel.js'

const product = { id: '3017620422003', name: 'Nutella', brand: 'Ferrero', packageLabel: '400 g', category: 'Spreads' }
let basket
beforeEach(() => { basket = { ...basketFields({ name: 'Weekly shop', budget: '10000' }), items: [], revision: 1, schemaVersion: 1 } })

describe('private basket validation and mutations', () => {
  it('validates names and budgets and preserves an explicit zero budget', () => {
    expect(basketFields({ name: '  Groceries  ', budget: 0 })).toMatchObject({ name: 'Groceries', budget: 0, currency: 'KZT' })
    expect(basketFields({ name: 'Groceries', budget: '' }).budget).toBeNull()
    expect(() => basketFields({ name: ' ' })).toThrow('basket name')
    expect(() => basketFields({ name: 'Groceries', budget: -1 })).toThrow('budget')
    expect(() => basketFields({ name: 'Groceries', budget: 'not a number' })).toThrow('budget')
  })
  it.each([0, -1, 1.5, 1000, '', 'no', Infinity])('rejects invalid package counts %s', (value) => {
    expect(() => packageCount(value)).toThrow('whole packages')
  })
  it('stores product snapshots, merges repeated additions, and leaves the input unchanged', () => {
    const one = changeBasket(basket, { type: 'add', product, quantity: 2 })
    const two = changeBasket(one, { type: 'add', product, quantity: 3 })
    expect(two.items).toEqual([{ ...basketProduct(product, 5) }])
    expect(one.items[0].quantity).toBe(2)
    expect(basket.items).toEqual([])
  })
  it('updates one quantity without losing other entries or metadata', () => {
    let current = changeBasket(basket, { type: 'add', product, quantity: 1 })
    current = changeBasket(current, { type: 'add', product: { ...product, id: '1234567890123', name: 'Milk' }, quantity: 2 })
    const updated = changeBasket(current, { type: 'quantity', productId: product.id, quantity: 5 })
    expect(updated.items.map((item) => item.quantity)).toEqual([5, 2])
    expect(updated.budget).toBe(10000)
    expect(() => changeBasket(basket, { type: 'quantity', productId: product.id, quantity: 2 })).toThrow('removed')
  })
  it('removes entries idempotently and preserves contents when details are edited', () => {
    const one = changeBasket(basket, { type: 'add', product, quantity: 2 })
    const renamed = changeBasket(one, { type: 'details', values: { name: 'Weekend', notes: 'Bring bags', budget: '' } })
    expect(renamed.items).toEqual(one.items)
    expect(renamed.name).toBe('Weekend')
    const removed = changeBasket(renamed, { type: 'remove', productId: product.id })
    expect(changeBasket(removed, { type: 'remove', productId: product.id }).items).toEqual([])
  })
  it('rejects unsupported stored records before rendering private content', () => {
    expect(() => decodeBasket('id', { ...basket, schemaVersion: 2 })).toThrow('unsupported')
    expect(() => decodeBasket('id', { ...basket, items: [{ productId: product.id, name: product.name, quantity: 0 }] })).toThrow('whole packages')
  })
})
