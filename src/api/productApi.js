import seed from './products.seed.json'
import { normalizeProductQuery, unitPrice } from './productModel.js'

export const PRODUCT_STORAGE_KEY = 'basketwise-products-v1'
export const CATALOG_CHANGED = 'basketwise:catalog-changed'

function request(operation) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      try { resolve(operation()) } catch (error) { reject(error) }
    }, 120)
  })
}

function readImports() {
  const raw = localStorage.getItem(PRODUCT_STORAGE_KEY)
  if (!raw) return []
  const products = JSON.parse(raw)
  if (!Array.isArray(products) || products.some((product) => !/^\d{8,14}$/.test(product?.id) || typeof product.name !== 'string')) {
    throw new Error('The saved product catalog could not be read. Export or repair its browser storage before importing more products.')
  }
  return products
}

function readCatalog() {
  // Existing seed records win on duplicate import, preserving their observations.
  const products = new Map(readImports().map((product) => [product.id, product]))
  for (const product of seed.products) products.set(product.id, product)
  return [...products.values()]
}

function observations(productId, query = {}) {
  return seed.prices.filter((price) => price.productId === productId &&
    (!query.store || price.storeId === query.store) &&
    (!query.freshness || Date.now() - Date.parse(price.observedAt + 'T00:00:00Z') <= Number(query.freshness) * 86400000) &&
    (query.minPrice === undefined || query.minPrice === '' || price.amount >= query.minPrice) &&
    (query.maxPrice === undefined || query.maxPrice === '' || price.amount <= query.maxPrice))
    .map((price) => ({ ...price, storeName: seed.stores.find((store) => store.id === price.storeId)?.name }))
}

function withPrices(product, query) {
  const prices = observations(product.id, query)
  const lowestPrice = prices.length ? Math.min(...prices.map((price) => price.amount)) : null
  return { ...product, prices, lowestPrice, unitPrice: unitPrice(product, lowestPrice) }
}

export function getProducts(query = '') {
  return request(() => {
    const selection = normalizeProductQuery(query)
    const catalog = readCatalog()
    const requiresPrice = Boolean(selection.store || selection.freshness || selection.minPrice !== '' || selection.maxPrice !== '')
    // Filtering and sorting run over the entire data source, before pagination.
    const matching = catalog.map((product) => withPrices(product, selection)).filter((product) => {
      const searchText = `${product.name} ${product.brand || ''} ${product.barcode}`.toLowerCase()
      return (!selection.search || searchText.includes(selection.search.toLowerCase())) &&
        (!selection.category || product.category === selection.category) &&
        (!selection.brand || (product.brand || 'Unspecified') === selection.brand) &&
        (!selection.unit || (product.unit || 'unknown') === selection.unit) &&
        (!requiresPrice || product.prices.length > 0)
    })
    const descending = selection.sort.endsWith('-desc')
    const field = selection.sort.replace('-desc', '')
    matching.sort((left, right) => {
      if (field === 'name') return (descending ? -1 : 1) * left.name.localeCompare(right.name) || left.id.localeCompare(right.id)
      const key = field === 'price' ? 'lowestPrice' : 'unitPrice'
      // Unknown prices always sort last, including descending order.
      if (left[key] === null && right[key] === null) return left.id.localeCompare(right.id)
      if (left[key] === null) return 1
      if (right[key] === null) return -1
      return (descending ? -1 : 1) * (left[key] - right[key]) || left.id.localeCompare(right.id)
    })
    const totalPages = Math.ceil(matching.length / selection.limit)
    const page = Math.min(selection.page, Math.max(1, totalPages))
    return {
      data: matching.slice((page - 1) * selection.limit, page * selection.limit),
      total: matching.length, totalPages, page, limit: selection.limit,
      facets: {
        categories: [...new Set(catalog.map((product) => product.category))].sort(),
        brands: [...new Set(catalog.map((product) => product.brand || 'Unspecified'))].sort(),
        stores: seed.stores,
      },
    }
  })
}

export function getProduct(id) {
  return request(() => {
    const product = /^\d{8,14}$/.test(id) && readCatalog().find((record) => record.id === id)
    if (!product) {
      const error = new Error('Product not found. Check the barcode or return to Products.')
      error.status = 404
      throw error
    }
    return withPrices(product)
  })
}

export function importProduct(product) {
  const save = () => {
    if (!/^\d{8,14}$/.test(product?.id) || !product.name?.trim() || product.source !== 'open-food-facts') {
      throw new Error('A valid Open Food Facts product is required.')
    }
    const existing = readCatalog().find((record) => record.id === product.id)
    if (existing) return { product: withPrices(existing), created: false }
    localStorage.setItem(PRODUCT_STORAGE_KEY, JSON.stringify([...readImports(), product]))
    window.dispatchEvent(new Event(CATALOG_CHANGED))
    return { product: withPrices(product), created: true }
  }
  // Web Locks serialize cross-tab imports on browsers that support them.
  return request(() => navigator.locks ? navigator.locks.request(PRODUCT_STORAGE_KEY, save) : save())
}
