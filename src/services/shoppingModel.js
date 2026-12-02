import { packageCount } from './basketModel.js'

// Money is stored/calculated in integer minor units (1 KZT = 100 tiyn).
export function moneyMinor(value, label = 'Amount') {
  const text = String(value).trim()
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(text)) throw new Error(`${label} must be a non-negative amount with at most two decimal places.`)
  const [whole, fraction = ''] = text.split('.')
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  if (!Number.isSafeInteger(result) || result > 100000000000) throw new Error(`${label} is too large.`)
  return result
}

export function quoteFingerprint(option) {
  return JSON.stringify([option.optionId, option.lines, option.totalMinor, option.travelMinor, option.budgetMinor, option.baselineMinor])
}

function latestPrices(book, maxAgeDays, asOf) {
  const latest = new Map()
  const today = Date.parse(asOf + 'T00:00:00Z')
  for (const price of book.prices) {
    const date = Date.parse(price.observedAt + 'T00:00:00Z')
    if (price.currency !== 'KZT' || !Number.isFinite(date) || date > today || (maxAgeDays && today - date > maxAgeDays * 86400000)) continue
    const key = `${price.productId}:${price.storeId}`
    const previous = latest.get(key)
    if (!previous || price.observedAt > previous.observedAt || (price.observedAt === previous.observedAt && price.id.localeCompare(previous.id) < 0)) latest.set(key, price)
  }
  return latest
}

function priceOption(basket, book, prices, stores, travelPerStoreMinor, optionId) {
  const lines = []
  const missing = []
  for (const item of basket.items) {
    const offers = stores.map((store) => prices.get(`${item.productId}:${store.id}`)).filter(Boolean)
    offers.sort((left, right) => moneyMinor(left.amount) - moneyMinor(right.amount) || left.storeId.localeCompare(right.storeId))
    if (!offers.length) { missing.push({ productId: item.productId, name: item.name }); continue }
    const offer = offers[0]
    const product = book.products.find((record) => record.id === item.productId)
    const packagePriceMinor = moneyMinor(offer.amount, 'Package price')
    const quantity = packageCount(item.quantity)
    const lineTotalMinor = packagePriceMinor * quantity
    if (!Number.isSafeInteger(lineTotalMinor)) throw new Error('The basket total exceeds the supported range.')
    lines.push({
      productId: item.productId, name: item.name, brand: item.brand || '', category: item.category,
      packageLabel: item.packageLabel || '', quantity,
      packageQuantity: product?.quantity || null, packageUnit: product?.unit || null,
      storeId: offer.storeId, storeName: book.stores.find((store) => store.id === offer.storeId).name,
      priceId: offer.id, packagePriceMinor, lineTotalMinor,
      observedAt: offer.observedAt, source: offer.source,
    })
  }
  const storeIds = [...new Set(lines.map((line) => line.storeId))].sort()
  const subtotalMinor = lines.reduce((sum, line) => sum + line.lineTotalMinor, 0)
  const travelMinor = storeIds.length * travelPerStoreMinor
  if (!Number.isSafeInteger(subtotalMinor + travelMinor)) throw new Error('The basket total exceeds the supported range.')
  return {
    optionId, kind: stores.length === 1 ? 'single' : 'split',
    storeIds, storeNames: storeIds.map((id) => book.stores.find((store) => store.id === id).name),
    lines, missing, coveredCount: lines.length, itemCount: basket.items.length,
    complete: missing.length === 0, currency: 'KZT', subtotalMinor, travelPerStoreMinor, travelMinor,
    totalMinor: missing.length ? null : subtotalMinor + travelMinor,
  }
}

export function compareBasket(basket, book, settings = {}) {
  if (!basket.items?.length) throw new Error('Add at least one product before comparing your basket.')
  if (basket.items.length > 100) throw new Error('A basket supports up to 100 different products.')
  if (book.stores.length > 8) throw new Error('Comparison supports up to eight stores.')
  const travelPerStoreMinor = moneyMinor(settings.travelPerStore ?? '0', 'Travel cost per store')
  if (travelPerStoreMinor > 100000000) throw new Error('Travel cost per store must be at most 1,000,000 KZT.')
  const maxAgeDays = Number(settings.maxAgeDays ?? 30)
  if (![0, 7, 30, 90].includes(maxAgeDays)) throw new Error('Choose a supported price observation age.')
  const asOf = settings.asOf || new Date().toISOString().slice(0, 10)
  const prices = latestPrices(book, maxAgeDays, asOf)
  const stores = [...book.stores].sort((left, right) => left.id.localeCompare(right.id))
  const single = stores.map((store) => {
    const option = priceOption(basket, book, prices, [store], travelPerStoreMinor, `single:${store.id}`)
    return { ...option, title: store.name }
  })
  const rank = (left, right) => left.totalMinor - right.totalMinor || left.storeIds.length - right.storeIds.length || left.storeIds.join().localeCompare(right.storeIds.join())
  let split = null
  // Check every store subset so travel cost can make fewer stores cheaper.
  for (let mask = 1; mask < 2 ** stores.length; mask++) {
    const subset = stores.filter((store, index) => mask & (1 << index))
    if (subset.length < 2) continue
    const option = priceOption(basket, book, prices, subset, travelPerStoreMinor, 'split')
    if (option.complete && option.storeIds.length > 1 && (!split || rank(option, split) < 0)) split = { ...option, title: 'Split-store shopping plan' }
  }
  const baselineMinor = [...single].filter((option) => option.complete).sort(rank)[0]?.totalMinor ?? null
  const budgetMinor = basket.budget === null || basket.budget === undefined ? null : moneyMinor(basket.budget, 'Basket budget')
  const options = [...single, ...(split ? [split] : [])].map((option) => {
    const result = {
      ...option, baselineMinor, budgetMinor,
      savingsMinor: option.complete && baselineMinor !== null ? baselineMinor - option.totalMinor : null,
      budgetRemainingMinor: option.complete && budgetMinor !== null ? budgetMinor - option.totalMinor : null,
      asOf, maxAgeDays,
    }
    return { ...result, fingerprint: quoteFingerprint(result) }
  })
  const complete = options.filter((option) => option.complete).sort(rank)
  return { options, bestId: complete[0]?.optionId || null, baselineMinor, asOf }
}

export function planSnapshot(option) {
  if (!option?.complete || !option.lines.length) throw new Error('Every basket item needs a usable price before a shopping plan can be saved.')
  const { fingerprint: _fingerprint, missing: _missing, complete: _complete, ...snapshot } = option
  return snapshot
}
