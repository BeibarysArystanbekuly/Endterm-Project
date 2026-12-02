import { doc, getDoc, getDocs, orderBy, query, runTransaction, serverTimestamp } from 'firebase/firestore/lite'
import { basketReference, userCollection } from './baskets.js'
import { getPriceBook } from '../api/priceApi.js'
import { compareBasket, planSnapshot } from './shoppingModel.js'

function recordReference(uid, collectionName, id) {
  if (!/^[a-zA-Z0-9-]{1,128}$/.test(id)) throw new Error('Invalid shopping record ID.')
  return doc(userCollection(uid, collectionName), id)
}

export async function getShoppingPlan(uid, id) {
  const record = await getDoc(recordReference(uid, 'shoppingPlans', id))
  if (!record.exists()) throw Object.assign(new Error('Shopping plan not found.'), { status: 404 })
  return { ...record.data(), id: record.id }
}

export async function getPurchase(uid, id) {
  const record = await getDoc(recordReference(uid, 'purchases', id))
  if (!record.exists()) throw Object.assign(new Error('Purchase record not found.'), { status: 404 })
  return { ...record.data(), id: record.id }
}

export async function listPurchases(uid) {
  const records = await getDocs(query(userCollection(uid, 'purchases'), orderBy('purchasedAt', 'desc')))
  return records.docs.map((record) => ({ ...record.data(), id: record.id }))
}

export async function saveShoppingPlan(uid, basketId, selection, operationId) {
  const basketRef = basketReference(uid, basketId)
  const planRef = recordReference(uid, 'shoppingPlans', operationId)
  try {
    await runTransaction(basketRef.firestore, async (transaction) => {
      const [basketRecord, existing] = await Promise.all([transaction.get(basketRef), transaction.get(planRef)])
      if (existing.exists()) return
      if (!basketRecord.exists()) throw new Error('This basket no longer exists.')
      const basket = basketRecord.data()
      if (basket.status === 'purchased') throw new Error('This basket has already been purchased.')
      if (basket.revision !== selection.basketRevision) throw new Error('Your basket changed. Refresh the comparison before saving.')
      const book = await getPriceBook(basket.items.map((item) => item.productId))
      const comparison = compareBasket(basket, book, { travelPerStore: selection.travelPerStore, maxAgeDays: selection.maxAgeDays })
      const option = comparison.options.find((candidate) => candidate.optionId === selection.optionId)
      if (!option || option.fingerprint !== selection.fingerprint) throw new Error('Prices or comparison settings changed. Refresh the comparison before saving.')
      const snapshot = planSnapshot(option)
      transaction.set(planRef, {
        ...snapshot, ownerId: uid, basketId, basketName: basket.name,
        basketRevision: basket.revision + 1, schemaVersion: 1, createdAt: serverTimestamp(),
    })
    transaction.update(basketRef, {
      savedPlanId: operationId, status: 'draft', purchaseId: null,
      revision: basket.revision + 1, updatedAt: serverTimestamp(),
      operationIds: [...(basket.operationIds || []).slice(-49), operationId],
    })
    })
  } catch (error) {
    if (!['permission-denied', 'aborted', 'already-exists', 'unavailable', 'deadline-exceeded'].includes(error.code)) throw error
    const completed = await getDoc(planRef).catch(() => null)
    if (!completed?.exists() || completed.data().basketId !== basketId) throw error
  }
  return operationId
}

export async function confirmPurchase(uid, basketId, planId) {
  const basketRef = basketReference(uid, basketId)
  const planRef = recordReference(uid, 'shoppingPlans', planId)
  // The plan ID is also the purchase ID, preventing duplicate confirmations.
  const purchaseRef = recordReference(uid, 'purchases', planId)
  try {
    await runTransaction(basketRef.firestore, async (transaction) => {
      const [basketRecord, planRecord, existing] = await Promise.all([transaction.get(basketRef), transaction.get(planRef), transaction.get(purchaseRef)])
      if (existing.exists()) return
      if (!basketRecord.exists() || !planRecord.exists()) throw new Error('The basket or saved shopping plan no longer exists.')
      const basket = basketRecord.data()
      const plan = planRecord.data()
      if (basket.status === 'purchased' || basket.savedPlanId !== planId || plan.basketId !== basketId || basket.revision !== plan.basketRevision) throw new Error('This shopping plan is out of date. Compare the current basket again.')
      transaction.set(purchaseRef, {
        ownerId: uid, basketId, planId, schemaVersion: 1,
        snapshot: plan, purchasedAt: serverTimestamp(),
    })
    transaction.update(basketRef, {
      status: 'purchased', purchaseId: planId,
      revision: basket.revision + 1, updatedAt: serverTimestamp(),
    })
    })
  } catch (error) {
    // A competing confirmation can finish before the server checks our rules.
    // Read the deterministic purchase record to resolve an ambiguous result.
    if (!['permission-denied', 'aborted', 'already-exists', 'unavailable', 'deadline-exceeded'].includes(error.code)) throw error
    const completed = await getDoc(purchaseRef).catch(() => null)
    if (!completed?.exists() || completed.data().basketId !== basketId || completed.data().planId !== planId) throw error
  }
  return planId
}
