import * as api from '../api/productApi.js'
import { canonicalProductQuery, normalizeExternalProduct } from '../api/productModel.js'
import { createQueryCache } from './queryCache.js'

const cache = createQueryCache({ ttlMs: 30000 })
const lookups = createQueryCache({ ttlMs: 300000, maxEntries: 20 })

export function getProducts(query = '', options) {
  const key = canonicalProductQuery(query)
  return cache.get(['products', key], () => api.getProducts(key), options)
}

export function getProduct(id, options) {
  return cache.get(['product', id], () => api.getProduct(id), options)
}

export function invalidateProducts() { cache.invalidate() }

export async function importProduct(product) {
  const result = await api.importProduct(product)
  invalidateProducts()
  return result
}

export function lookupProduct(barcode) {
  const code = barcode.trim()
  if (!/^\d{8,14}$/.test(code)) return Promise.reject(new Error('Enter an 8–14 digit product barcode.'))
  return lookups.get(['barcode', code], async () => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 10000)
    try {
      const fields = 'code,product_name,brands,quantity,product_quantity,product_quantity_unit,categories_tags,image_front_small_url'
      const response = await fetch(`https://world.openfoodfacts.org/api/v3/product/${code}.json?fields=${fields}`, {
        signal: controller.signal, credentials: 'omit',
        headers: { 'X-User-Agent': 'BasketWise/1.0 (https://endterm-project-c0b1a.web.app)' },
      })
      if (response.status === 429) throw new Error('Open Food Facts request limit reached. Wait a minute and retry.')
      if (response.status === 404) throw new Error('No product was found for this barcode.')
      if (!response.ok) throw new Error('Open Food Facts is temporarily unavailable. Your saved catalog is still available.')
      const data = await response.json()
      if (!data.product) throw new Error('No product was found for this barcode.')
      return normalizeExternalProduct(data.product, code)
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('Product lookup timed out. Try again shortly.')
      if (error instanceof SyntaxError) throw new Error('The product response could not be read. Try the lookup again shortly.')
      if (error instanceof TypeError) throw new Error('Could not reach Open Food Facts. Check your connection and retry.')
      throw error
    } finally { clearTimeout(timeout) }
  })
}
