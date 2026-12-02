import { beforeEach, describe, expect, it, vi } from 'vitest'
import seed from '../src/api/products.seed.json'
import * as api from '../src/api/productApi.js'
import { getProducts, importProduct, invalidateProducts, lookupProduct } from '../src/services/products.js'
import { normalizeProductQuery, unitPrice } from '../src/api/productModel.js'

beforeEach(() => {
  localStorage.clear()
  invalidateProducts()
  vi.unstubAllGlobals()
})

describe('BasketWise catalog', () => {
  it('ships 100 real product records and separately labelled, referentially valid demo prices', () => {
    expect(seed.products).toHaveLength(100)
    expect(new Set(seed.products.map((product) => product.id)).size).toBe(100)
    for (const price of seed.prices) {
      expect(price.source).toBe('demo')
      expect(price.amount).toBeGreaterThan(0)
      expect(seed.products.some((product) => product.id === price.productId)).toBe(true)
      expect(seed.stores.some((store) => store.id === price.storeId)).toBe(true)
    }
  })

  it('searches the complete catalog before pagination, including records outside the first page', async () => {
    const target = [...seed.products].sort((a, b) => a.name.localeCompare(b.name)).at(-1)
    const result = await api.getProducts(`search=${target.barcode}&limit=10`)
    expect(result.total).toBe(1)
    expect(result.data[0].id).toBe(target.id)
  })

  it('combines category, brand, store, package unit, price range and age before counting', async () => {
    const target = seed.products.find((product) => product.quantity && product.brand)
    const observation = seed.prices.find((price) => price.productId === target.id)
    const query = new URLSearchParams({ search: target.barcode, category: target.category, brand: target.brand, store: observation.storeId, unit: target.unit, minPrice: observation.amount, maxPrice: observation.amount, freshness: '90' })
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-02T12:00:00Z'))
    const result = await api.getProducts(query)
    expect(result.total).toBe(1)
    expect(result.data[0].prices).toHaveLength(1)
    query.set('minPrice', String(observation.amount + 1))
    expect((await api.getProducts(query)).total).toBe(0)
  })

  it('sorts numeric prices before slicing pages and clamps out-of-range pages', async () => {
    const first = await api.getProducts('sort=price&limit=10')
    const second = await api.getProducts('sort=price&limit=10&page=2')
    expect(first.total).toBe(100)
    expect(first.data.at(-1).lowestPrice).toBeLessThanOrEqual(second.data[0].lowestPrice)
    expect(new Set([...first.data, ...second.data].map((product) => product.id)).size).toBe(20)
    expect((await api.getProducts('page=999&limit=10')).page).toBe(10)
  })

  it('does not invent unit prices for missing packaging and converts grams and millilitres correctly', () => {
    expect(unitPrice({ quantity: 500, unit: 'g' }, 750)).toBe(1500)
    expect(unitPrice({ quantity: 250, unit: 'ml' }, 500)).toBe(2000)
    expect(unitPrice({ quantity: null, unit: null }, 500)).toBeNull()
  })

  it('shares unchanged requests and rejects invalid IDs separately from list fetching', async () => {
    const first = getProducts('sort=name&limit=10')
    expect(getProducts('limit=10&sort=name')).toBe(first)
    await first
    await expect(api.getProduct('invalid')).rejects.toMatchObject({ status: 404 })
  })

  it('persists product imports across reads, avoids duplicates, and keeps unknown prices last', async () => {
    const product = { ...seed.products[0], id: '1234567890123', barcode: '1234567890123', name: 'Imported test product' }
    expect((await importProduct(product)).created).toBe(true)
    expect((await importProduct(product)).created).toBe(false)
    expect((await api.getProduct(product.id)).prices).toEqual([])
    expect((await api.getProducts('sort=price-desc&limit=50&page=3')).data.at(-1).id).toBe(product.id)
    expect((await getProducts('search=Imported')).total).toBe(1)
  })

  it('does not report import success when persistence fails', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage is full') })
    await expect(importProduct({ ...seed.products[0], id: '1234567890124', barcode: '1234567890124' })).rejects.toThrow('Storage is full')
  })

  it('validates public barcode lookups, normalizes packaging, and caches successful responses', async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ product: { product_name: 'Test milk', brands: 'Test brand', quantity: '1 L', product_quantity: 1, product_quantity_unit: 'l', categories_tags: ['en:dairy'] } }) })
    vi.stubGlobal('fetch', fetch)
    await expect(lookupProduct('bad')).rejects.toThrow('8–14 digit')
    expect(fetch).not.toHaveBeenCalled()
    const product = await lookupProduct('1234567890125')
    expect(product).toMatchObject({ quantity: 1000, unit: 'ml', category: 'dairy' })
    await lookupProduct('1234567890125')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('surfaces API outages without saving a product and does not cache errors', async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: false, status: 503 })
    vi.stubGlobal('fetch', fetch)
    await expect(lookupProduct('1234567890126')).rejects.toThrow('temporarily unavailable')
    await expect(lookupProduct('1234567890126')).rejects.toThrow()
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(localStorage.getItem(api.PRODUCT_STORAGE_KEY)).toBeNull()
  })

  it('reports malformed public JSON and permits a successful retry of the same barcode', async () => {
    const fetch = vi.fn().mockResolvedValueOnce({ ok: true, status: 200, json: async () => { throw new SyntaxError('Bad JSON') } }).mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ product: { product_name: 'Recovered product' } }) })
    vi.stubGlobal('fetch', fetch)
    await expect(lookupProduct('1234567890198')).rejects.toThrow('product response could not be read')
    await expect(lookupProduct('1234567890198')).resolves.toMatchObject({ name: 'Recovered product' })
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('normalizes unsupported query values and preserves zero-price bounds', () => {
    expect(normalizeProductQuery('page=-1&limit=999&minPrice=0&maxPrice=bad&sort=bad')).toMatchObject({ page: 1, limit: 20, minPrice: 0, maxPrice: '', sort: 'name' })
  })
})
