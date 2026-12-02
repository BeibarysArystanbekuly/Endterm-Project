// Dashboard summaries are derived from complete owner records, never a paginated preview.
// Monetary amounts are integer tiyn. Purchase dates and period boundaries use UTC.
export function purchaseDate(purchase) {
  const value = purchase.purchasedAt?.toDate?.()
  return value instanceof Date && Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 10) : null
}

export function dashboardSelection(params) {
  return { period: ['7', '30', '90'].includes(params.get('period')) ? params.get('period') : 'all', store: params.get('store') || '' }
}

export function shoppingDashboard(baskets, purchases, selection, now = new Date()) {
  const today = now.toISOString().slice(0, 10)
  const days = selection.period === 'all' ? null : Number(selection.period)
  const start = days ? new Date(Date.parse(today + 'T00:00:00Z') - (days - 1) * 86400000).toISOString().slice(0, 10) : null
  const records = purchases.filter((purchase) => {
    const date = purchaseDate(purchase)
    return date && date <= today && (!start || date >= start) && (!selection.store || purchase.snapshot.storeIds.includes(selection.store))
  }).sort((a, b) => b.purchasedAt.toDate().getTime() - a.purchasedAt.toDate().getTime() || a.id.localeCompare(b.id))
  const stores = new Map()
  const byStore = new Map()
  const byCategory = new Map()
  let totalMinor = 0, travelMinor = 0, packages = 0, savingsMinor = 0, baselineCount = 0
  for (const purchase of purchases) {
    purchase.snapshot.storeIds.forEach((id, index) => stores.set(id, purchase.snapshot.storeNames[index]))
  }
  for (const purchase of records) {
    const plan = purchase.snapshot
    totalMinor += plan.totalMinor
    travelMinor += plan.travelMinor
    if (plan.savingsMinor !== null) { savingsMinor += plan.savingsMinor; baselineCount++ }
    for (const line of plan.lines) {
      packages += line.quantity
      const store = byStore.get(line.storeId) || { id: line.storeId, name: line.storeName, amountMinor: 0, packages: 0 }
      store.amountMinor += line.lineTotalMinor
      store.packages += line.quantity
      byStore.set(line.storeId, store)
      const categoryName = line.category || 'Unspecified'
      const category = byCategory.get(categoryName) || { id: categoryName, name: categoryName, amountMinor: 0, packages: 0 }
      category.amountMinor += line.lineTotalMinor
      category.packages += line.quantity
      byCategory.set(categoryName, category)
    }
  }
  const rank = (a, b) => b.amountMinor - a.amountMinor || a.name.localeCompare(b.name)
  return {
    statistics: { trips: records.length, totalMinor, travelMinor, packages, savingsMinor: baselineCount ? savingsMinor : null, baselineCount, draftBaskets: baskets.filter((basket) => basket.status !== 'purchased').length },
    byStore: [...byStore.values()].sort(rank), byCategory: [...byCategory.values()].sort(rank),
    stores: [...stores].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
    records, start, today,
  }
}
