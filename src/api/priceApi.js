import seed from './products.seed.json' with { type: 'json' }

// A separate asynchronous price resource. Seeded observations are fictional.
export async function getPriceBook(productIds) {
  if (!Array.isArray(productIds) || productIds.length > 100 || productIds.some((id) => !/^\d{8,14}$/.test(id))) throw new Error('Choose up to 100 valid products for comparison.')
  await new Promise((resolve) => setTimeout(resolve, 120))
  const ids = new Set(productIds)
  return {
    products: seed.products.filter((product) => ids.has(product.id)),
    prices: seed.prices.filter((price) => ids.has(price.productId)),
    stores: seed.stores,
  }
}
