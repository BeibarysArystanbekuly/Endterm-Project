import { getApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { collection, doc, getDocs, getFirestore, orderBy, query, runTransaction, serverTimestamp } from 'firebase/firestore/lite'
import { basketFields, changeBasket, decodeBasket } from './basketModel.js'

export function userCollection(uid, resource = 'baskets') {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('Reconnect to load or save private baskets.')
  if (!uid || getAuth(getApp()).currentUser?.uid !== uid) throw new Error('Sign in again to access your baskets.')
  // Firestore Lite has no persistent local cache. Account data is read online.
  return collection(getFirestore(getApp()), 'basketwiseUsers', uid, resource)
}

export function basketReference(uid, id) {
  if (!/^[a-zA-Z0-9-]{1,128}$/.test(id)) throw new Error('Invalid basket ID.')
  return doc(userCollection(uid), id)
}

export async function listBaskets(uid) {
  const snapshot = await getDocs(query(userCollection(uid), orderBy('updatedAt', 'desc')))
  return snapshot.docs.map((record) => decodeBasket(record.id, record.data()))
}

export async function createBasket(uid, values, operationId) {
  const fields = basketFields(values)
  const reference = basketReference(uid, operationId)
  await runTransaction(reference.firestore, async (transaction) => {
    const existing = await transaction.get(reference)
    if (existing.exists()) return
    transaction.set(reference, {
      ...fields, ownerId: uid, items: [], schemaVersion: 1,
      revision: 1, operationIds: [operationId],
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    })
  })
  return operationId
}

export async function updateBasket(uid, id, change, operationId) {
  const reference = basketReference(uid, id)
  await runTransaction(reference.firestore, async (transaction) => {
    const record = await transaction.get(reference)
    if (!record.exists()) throw new Error('This basket no longer exists. Refresh your baskets.')
    const current = record.data()
    decodeBasket(record.id, current)
    if (current.operationIds?.includes(operationId)) return
    const next = changeBasket(current, change)
    transaction.update(reference, {
      name: next.name, notes: next.notes, budget: next.budget, currency: next.currency,
      items: next.items, savedPlanId: null, status: 'draft', purchaseId: null, revision: current.revision + 1,
      operationIds: [...(current.operationIds || []).slice(-49), operationId],
      updatedAt: serverTimestamp(),
    })
  })
}

export async function deleteBasket(uid, id) {
  const reference = basketReference(uid, id)
  await runTransaction(reference.firestore, async (transaction) => {
    const record = await transaction.get(reference)
    if (record.exists()) transaction.delete(reference)
  })
}

export function basketError(error) {
  if (error.code === 'permission-denied') return 'Access was denied. Sign in to the account that owns this basket.'
  if (['unavailable', 'deadline-exceeded'].includes(error.code)) return 'Basket storage is unreachable. Reconnect and retry; your saved baskets remain in your account.'
  if (error.code === 'unauthenticated') return 'Your session has expired. Sign in again.'
  return error.message || 'The basket could not be saved. Please retry.'
}
