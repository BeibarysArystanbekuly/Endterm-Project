// Explicit live Task 3 verification. Disposable accounts and records are removed.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, createUserWithEmailAndPassword, signOut, signInWithEmailAndPassword, deleteUser } from 'firebase/auth'
import { collection, doc, getDoc, getDocs, getFirestore, setDoc, updateDoc, deleteDoc, serverTimestamp, setLogLevel } from 'firebase/firestore/lite'
import * as baskets from '../src/services/baskets.js'
import * as shopping from '../src/services/shopping.js'
import { compareBasket } from '../src/services/shoppingModel.js'
import { getPriceBook } from '../src/api/priceApi.js'

setLogLevel('silent')
const env = Object.fromEntries((await readFile(new URL('../.env.local', import.meta.url), 'utf8')).split(/\r?\n/).filter((line) => line.includes('=')).map((line) => {
  const index = line.indexOf('=')
  return [line.slice(0, index).trim(), line.slice(index + 1).trim().replace(/^['"]|['"]$/g, '')]
}))
assert.equal(env.VITE_FIREBASE_PROJECT_ID, 'task-6-b7966')
const config = { projectId: env.VITE_FIREBASE_PROJECT_ID, apiKey: env.VITE_FIREBASE_API_KEY, appId: env.VITE_FIREBASE_APP_ID }
const apps = [initializeApp(config), initializeApp(config, 'shopping-other'), initializeApp(config, 'shopping-guest'), initializeApp(config, 'shopping-device')]
const accounts = []
const seed = JSON.parse(await readFile(new URL('../src/api/products.seed.json', import.meta.url), 'utf8'))
const settings = { travelPerStore: '2.50', maxAgeDays: 0 }
async function denied(operation) { await assert.rejects(operation, (error) => error.code === 'permission-denied') }
async function selection(uid, basketId) {
  const basket = (await baskets.listBaskets(uid)).find((record) => record.id === basketId)
  const book = await getPriceBook(basket.items.map((item) => item.productId))
  const comparison = compareBasket(basket, book, settings)
  const option = comparison.options.find((record) => record.optionId === comparison.bestId) || comparison.options[0]
  return { ...settings, optionId: option.optionId, fingerprint: option.fingerprint, basketRevision: basket.revision }
}
try {
  for (const app of apps.slice(0, 2)) {
    const auth = getAuth(app)
    const email = `basketwise-shopping-${randomUUID()}@example.com`
    const password = randomUUID() + '!9a'
    const result = await createUserWithEmailAndPassword(auth, email, password)
    accounts.push({ auth, email, password, uid: result.user.uid })
  }
  const [owner, other] = accounts
  const basketId = randomUUID()
  await baskets.createBasket(owner.uid, { name: 'Shopping workflow check', budget: 10000 }, basketId)
  await baskets.updateBasket(owner.uid, basketId, { type: 'add', product: seed.products[0], quantity: 2 }, randomUUID())
  await baskets.updateBasket(owner.uid, basketId, { type: 'add', product: seed.products[1], quantity: 1 }, randomUUID())
  const before = await selection(owner.uid, basketId)
  const oldPlan = randomUUID()
  await shopping.saveShoppingPlan(owner.uid, basketId, before, oldPlan)
  await shopping.saveShoppingPlan(owner.uid, basketId, before, oldPlan)
  await baskets.updateBasket(owner.uid, basketId, { type: 'quantity', productId: seed.products[0].id, quantity: 3 }, randomUUID())
  await assert.rejects(shopping.confirmPurchase(owner.uid, basketId, oldPlan), /out of date/)
  await assert.rejects(shopping.saveShoppingPlan(owner.uid, basketId, before, randomUUID()), /basket changed/)
  const fresh = await selection(owner.uid, basketId)
  await assert.rejects(shopping.saveShoppingPlan(owner.uid, basketId, { ...fresh, fingerprint: 'tampered' }, randomUUID()), /settings changed/)
  await baskets.updateBasket(owner.uid, basketId, { type: 'add', product: { id: '1234567890123', name: 'Unpriced product' }, quantity: 1 }, randomUUID())
  await assert.rejects(shopping.saveShoppingPlan(owner.uid, basketId, await selection(owner.uid, basketId), randomUUID()), /Every basket item/)
  await baskets.updateBasket(owner.uid, basketId, { type: 'remove', productId: '1234567890123' }, randomUUID())
  const planId = randomUUID()
  await shopping.saveShoppingPlan(owner.uid, basketId, await selection(owner.uid, basketId), planId)
  const plan = await shopping.getShoppingPlan(owner.uid, planId)
  console.log('Saved plans retain exact totals and reject stale baskets, changed quotes and missing prices.')
  const db = getFirestore(apps[0])
  const basketRef = doc(db, 'basketwiseUsers', owner.uid, 'baskets', basketId)
  const planRef = doc(db, 'basketwiseUsers', owner.uid, 'shoppingPlans', planId)
  const purchaseRef = doc(db, 'basketwiseUsers', owner.uid, 'purchases', planId)
  const { id: _id, ...planData } = plan
  await denied(setDoc(purchaseRef, { ownerId: owner.uid, basketId, planId, schemaVersion: 1, snapshot: planData, purchasedAt: serverTimestamp() }))
  await denied(updateDoc(basketRef, { status: 'purchased', purchaseId: planId, revision: plan.basketRevision + 1, updatedAt: serverTimestamp() }))
  await denied(setDoc(doc(db, 'basketwiseUsers', owner.uid, 'shoppingPlans', randomUUID()), { ...planData, basketRevision: plan.basketRevision + 1, createdAt: serverTimestamp() }))
  await denied(updateDoc(planRef, { totalMinor: 1 }))
  console.log('Rules reject standalone purchase writes, forged basket transitions and saved-plan edits.')
  await Promise.all([shopping.confirmPurchase(owner.uid, basketId, planId), shopping.confirmPurchase(owner.uid, basketId, planId)])
  await shopping.confirmPurchase(owner.uid, basketId, planId)
  const purchases = await shopping.listPurchases(owner.uid)
  assert.equal(purchases.length, 1)
  assert.equal(purchases[0].snapshot.totalMinor, plan.totalMinor)
  assert.equal((await baskets.listBaskets(owner.uid))[0].status, 'purchased')
  await assert.rejects(baskets.updateBasket(owner.uid, basketId, { type: 'quantity', productId: seed.products[0].id, quantity: 1 }, randomUUID()), /purchased/)
  await denied(updateDoc(basketRef, { status: 'draft', savedPlanId: null, purchaseId: null, revision: plan.basketRevision + 2, updatedAt: serverTimestamp() }))
  await denied(updateDoc(purchaseRef, { 'snapshot.totalMinor': 1 }))
  for (const resource of ['shoppingPlans', 'purchases']) {
    await denied(getDoc(doc(getFirestore(apps[1]), 'basketwiseUsers', owner.uid, resource, planId)))
    await denied(getDocs(collection(getFirestore(apps[1]), 'basketwiseUsers', owner.uid, resource)))
    await denied(deleteDoc(doc(getFirestore(apps[1]), 'basketwiseUsers', owner.uid, resource, planId)))
    await denied(getDoc(doc(getFirestore(apps[2]), 'basketwiseUsers', owner.uid, resource, planId)))
  }
  console.log('Concurrent/repeated confirmations create exactly one purchase. Purchased baskets and snapshots are protected.')
  await signOut(owner.auth)
  await signInWithEmailAndPassword(owner.auth, owner.email, owner.password)
  assert.equal((await shopping.listPurchases(owner.uid)).length, 1)
  await signInWithEmailAndPassword(getAuth(apps[3]), owner.email, owner.password)
  assert.equal((await getDoc(doc(getFirestore(apps[3]), 'basketwiseUsers', owner.uid, 'purchases', planId))).data().snapshot.totalMinor, plan.totalMinor)
  await baskets.deleteBasket(owner.uid, basketId)
  assert.equal((await shopping.getPurchase(owner.uid, planId)).snapshot.lines.length, 2)
  console.log('Purchase history survives logout/login, a fresh client and deletion of its original basket.')
} finally {
  for (let index = 0; index < accounts.length; index++) {
    const account = accounts[index]
    if (!account.auth.currentUser) await signInWithEmailAndPassword(account.auth, account.email, account.password)
    for (const resource of ['baskets', 'shoppingPlans', 'purchases']) {
      const records = await getDocs(collection(getFirestore(apps[index]), 'basketwiseUsers', account.uid, resource))
      await Promise.all(records.docs.map((record) => deleteDoc(record.ref)))
    }
    await deleteUser(account.auth.currentUser)
  }
  await Promise.all(apps.map(deleteApp))
  console.log('Disposable shopping verification accounts and records cleaned up.')
}
