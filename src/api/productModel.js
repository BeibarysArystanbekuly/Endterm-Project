// Product IDs are barcodes. Missing packaging values remain null, never guessed.
// Product { id, name, brand, barcode, category, quantity:g|ml amount|null,
//   unit:'g'|'ml'|null, packageLabel, imageUrl, source, sourceUrl, importedAt, market }
// PriceObservation { id, productId, storeId, amount, currency, observedAt, source }
// Demo prices are fictional KZT observations, never current retailer offers.
export const PRODUCT_SORTS = ['name', 'name-desc', 'price', 'price-desc', 'unitPrice', 'unitPrice-desc']
export const PRODUCT_FILTERS = ['category', 'brand', 'store', 'minPrice', 'maxPrice', 'unit', 'freshness']

export function normalizeProductQuery(query = '') {
  const params = new URLSearchParams(query)
  const number = (field) => {
    const raw = params.get(field)
    return raw !== null && raw !== '' && Number.isFinite(Number(raw)) && Number(raw) >= 0 ? Number(raw) : ''
  }
  const page = Number(params.get('page'))
  const limit = Number(params.get('limit'))
  return {
    search: (params.get('search') || '').trim().slice(0, 160),
    category: params.get('category') || '', brand: params.get('brand') || '',
    store: params.get('store') || '', minPrice: number('minPrice'), maxPrice: number('maxPrice'),
    unit: ['g', 'ml', 'unknown'].includes(params.get('unit')) ? params.get('unit') : '',
    freshness: ['7', '30', '90'].includes(params.get('freshness')) ? params.get('freshness') : '',
    sort: PRODUCT_SORTS.includes(params.get('sort')) ? params.get('sort') : 'name',
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    limit: [10, 20, 50].includes(limit) ? limit : 20,
  }
}

export function canonicalProductQuery(query) {
  return new URLSearchParams(Object.entries(normalizeProductQuery(query)).map(([key, value]) => [key, String(value)])).toString()
}

export function unitPrice(product, amount) {
  if (!product.quantity || !['g', 'ml'].includes(product.unit) || amount === null) return null
  return amount / product.quantity * 1000
}

export function formatPrice(amount, currency = 'KZT') {
  if (amount === null || amount === undefined) return 'No price recorded'
  return new Intl.NumberFormat('en', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount)
}

export function normalizeExternalProduct(raw, code) {
  if (!raw?.product_name?.trim()) throw new Error('This product has no usable name in Open Food Facts.')
  const quantity = Number(raw.product_quantity)
  const unit = raw.product_quantity_unit
  const hasQuantity = quantity > 0 && Number.isFinite(quantity) && ['g', 'kg', 'ml', 'l'].includes(unit)
  const categories = (raw.categories_tags || []).filter((tag) => tag.startsWith('en:'))
  const image = raw.image_front_small_url
  return {
    id: code, barcode: code, name: raw.product_name.trim(), brand: raw.brands || null,
    category: categories.length ? categories.at(-1).slice(3).replaceAll('-', ' ') : 'Uncategorized',
    quantity: hasQuantity ? quantity * (['kg', 'l'].includes(unit) ? 1000 : 1) : null,
    unit: hasQuantity ? (['g', 'kg'].includes(unit) ? 'g' : 'ml') : null,
    packageLabel: raw.quantity || null,
    imageUrl: typeof image === 'string' && image.startsWith('https://images.openfoodfacts.org/') ? image : null,
    source: 'open-food-facts', sourceUrl: `https://world.openfoodfacts.org/product/${code}`,
    importedAt: new Date().toISOString(), market: null,
  }
}
