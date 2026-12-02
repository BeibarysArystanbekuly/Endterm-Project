// Private Basket v1 lives at basketwiseUsers/{uid}/baskets/{id}.
// Entries contain a product snapshot plus an integer number of packages.
export const MAX_BASKET_ITEMS = 100

export function basketFields(values) {
  const name = String(values.name || '').trim()
  const notes = String(values.notes || '').trim()
  const budget = values.budget === '' || values.budget === null || values.budget === undefined ? null : Number(values.budget)
  if (!name || name.length > 80) throw new Error('Use a basket name between 1 and 80 characters.')
  if (notes.length > 1000) throw new Error('Keep notes within 1,000 characters.')
  if (budget !== null && (!Number.isFinite(budget) || budget < 0 || budget > 1000000000)) throw new Error('Enter a budget between 0 and 1,000,000,000 KZT, or leave it empty.')
  return { name, notes, budget, currency: 'KZT' }
}

export function packageCount(value) {
  const quantity = Number(value)
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) throw new Error('Choose between 1 and 999 whole packages.')
  return quantity
}

export function basketProduct(product, quantity) {
  if (!/^\d{8,14}$/.test(product?.id) || !product.name?.trim()) throw new Error('Choose a valid catalog product.')
  return {
    productId: product.id, name: product.name.slice(0, 200),
    brand: (product.brand || '').slice(0, 160),
    packageLabel: (product.packageLabel || '').slice(0, 120),
    category: (product.category || 'Uncategorized').slice(0, 160),
    quantity: packageCount(quantity),
  }
}

export function changeBasket(basket, change) {
  if (basket.status === 'purchased') throw new Error('This basket has been purchased. Create another basket for a new shopping trip.')
  if (change.type === 'details') return { ...basket, ...basketFields(change.values) }
  const items = [...basket.items]
  const index = items.findIndex((item) => item.productId === change.productId)
  if (change.type === 'remove') {
    return { ...basket, items: items.filter((item) => item.productId !== change.productId) }
  }
  if (change.type === 'quantity') {
    if (index === -1) throw new Error('This product was removed from the basket. Refresh and try again.')
    items[index] = { ...items[index], quantity: packageCount(change.quantity) }
  } else if (change.type === 'add') {
    const entry = basketProduct(change.product, change.quantity)
    const existing = items.findIndex((item) => item.productId === entry.productId)
    if (existing === -1) {
      if (items.length >= MAX_BASKET_ITEMS) throw new Error('A basket can contain up to 100 different products.')
      items.push(entry)
    } else items[existing] = { ...items[existing], quantity: packageCount(items[existing].quantity + entry.quantity) }
  } else throw new Error('Unknown basket operation.')
  return { ...basket, items }
}

export function decodeBasket(id, data) {
  if (!data || data.schemaVersion !== 1 || !Array.isArray(data.items) || data.items.length > MAX_BASKET_ITEMS || !Number.isInteger(data.revision)) throw new Error('A saved basket has an unsupported format.')
  basketFields(data)
  for (const item of data.items) {
    if (!/^\d{8,14}$/.test(item.productId) || typeof item.name !== 'string' || !item.name) throw new Error('A basket contains an invalid product record.')
    packageCount(item.quantity)
  }
  return { ...data, id, status: data.status || 'draft', savedPlanId: data.savedPlanId || null, purchaseId: data.purchaseId || null, createdAt: data.createdAt?.toDate?.().toISOString() || null, updatedAt: data.updatedAt?.toDate?.().toISOString() || null }
}
