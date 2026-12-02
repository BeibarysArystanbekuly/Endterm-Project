// Explicit live verification. Creates and removes its own disposable test accounts.
// Run manually with: node tests/live-baskets.mjs
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { initializeApp, deleteApp } from 'firebase/app'
import { createUserWithEmailAndPassword, deleteUser, getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { collection, doc, getDoc, getDocs, getFirestore, serverTimestamp, setDoc, updateDoc, deleteDoc } from 'firebase/firestore/lite'
import * as baskets from '../src/services/baskets.js'

const env = Object.fromEntries((await readFile(new URL('../.env.local', import.meta.url), 'utf8')).split(/\r?\n/).filter((line) => line.includes('=')).map((line) => {
  const index = line.indexOf('=')
  return [line.slice(0, index).trim(), line.slice(index + 1).trim().replace(/^['"]|['"]$/g, '')]
}))
assert.equal(env.VITE_FIREBASE_PROJECT_ID, 'task-6-b7966')
const config = { projectId: env.VITE_FIREBASE_PROJECT_ID, apiKey: env.VITE_FIREBASE_API_KEY, appId: env.VITE_FIREBASE_APP_ID }
const applications = [initializeApp(config), initializeApp(config, 'basket-isolation-other'), initializeApp(config, 'basket-isolation-guest'), initializeApp(config, 'basket-second-device')]
const accounts = []
let basketId
const product = { id: '3017620422003', name: 'Nutella', brand: 'Ferrero', packageLabel: '400 g', category: 'Spreads' }
async function denied(operation) { await assert.rejects(operation, (error) => error.code === 'permission-denied') }
try {
  for (const app of applications.slice(0, 2)) {
    const email = `basketwise-check-${randomUUID()}@example.com`
    const password = randomUUID() + '!9a'
    const auth = getAuth(app)
    const credential = await createUserWithEmailAndPassword(auth, email, password)
    accounts.push({ auth, email, password, uid: credential.user.uid })
  }
  const [owner, other] = accounts
  basketId = randomUUID()
  await baskets.createBasket(owner.uid, { name: 'Basket security check', budget: 10000 }, basketId)
  await baskets.createBasket(owner.uid, { name: 'Basket security check', budget: 10000 }, basketId)
  assert.equal((await baskets.listBaskets(owner.uid)).length, 1)
  const addId = randomUUID()
  await baskets.updateBasket(owner.uid, basketId, { type: 'add', product, quantity: 1 }, addId)
  await baskets.updateBasket(owner.uid, basketId, { type: 'add', product, quantity: 1 }, addId)
  await Promise.all([1, 2].map(() => baskets.updateBasket(owner.uid, basketId, { type: 'add', product, quantity: 1 }, randomUUID())))
  assert.equal((await baskets.listBaskets(owner.uid))[0].items[0].quantity, 3)
  await baskets.updateBasket(owner.uid, basketId, { type: 'details', values: { name: 'Renamed basket', budget: 12000, notes: 'Saved privately' } }, randomUUID())
  await baskets.updateBasket(owner.uid, basketId, { type: 'quantity', productId: product.id, quantity: 5 }, randomUUID())
  console.log('Live create, edit, quantity changes, retry deduplication and concurrent additions passed.')
  const path = ['basketwiseUsers', owner.uid, 'baskets', basketId]
  const otherRef = doc(getFirestore(applications[1]), ...path)
  await denied(getDoc(otherRef))
  await denied(getDocs(collection(getFirestore(applications[1]), 'basketwiseUsers', owner.uid, 'baskets')))
  await denied(updateDoc(otherRef, { name: 'Unauthorized edit' }))
  await denied(deleteDoc(otherRef))
  await denied(getDoc(doc(getFirestore(applications[2]), ...path)))
  const ownedRef = doc(getFirestore(applications[0]), ...path)
  await denied(updateDoc(ownedRef, { ownerId: other.uid, updatedAt: serverTimestamp(), revision: 6 }))
  await denied(setDoc(doc(getFirestore(applications[1]), 'basketwiseUsers', other.uid, 'baskets', randomUUID()), { ownerId: owner.uid, name: 'Spoofed owner' }))
  assert.equal((await getDocs(collection(getFirestore(applications[1]), 'basketwiseUsers', other.uid, 'baskets'))).size, 0)
  console.log('Live ownership rules denied guest access, cross-account list/read/update/delete, and owner spoofing.')
  await signOut(owner.auth)
  await signInWithEmailAndPassword(owner.auth, owner.email, owner.password)
  assert.equal((await baskets.listBaskets(owner.uid))[0].items[0].quantity, 5)
  await signInWithEmailAndPassword(getAuth(applications[3]), owner.email, owner.password)
  assert.equal((await getDoc(doc(getFirestore(applications[3]), ...path))).data().name, 'Renamed basket')
  console.log('Private data survived logout/login and appeared in an independent client session.')
  await baskets.updateBasket(owner.uid, basketId, { type: 'remove', productId: product.id }, randomUUID())
  assert.equal((await baskets.listBaskets(owner.uid))[0].items.length, 0)
  await baskets.deleteBasket(owner.uid, basketId)
  await baskets.deleteBasket(owner.uid, basketId)
  assert.equal((await baskets.listBaskets(owner.uid)).length, 0)
  console.log('Live removal and idempotent basket deletion passed.')
} finally {
  if (basketId && accounts[0]) {
    const account = accounts[0]
    if (!account.auth.currentUser) await signInWithEmailAndPassword(account.auth, account.email, account.password)
    await baskets.deleteBasket(account.uid, basketId).catch((error) => console.error('Test basket cleanup failed:', error.code))
  }
  for (const account of accounts) {
    if (!account.auth.currentUser) await signInWithEmailAndPassword(account.auth, account.email, account.password)
    await deleteUser(account.auth.currentUser)
  }
  await Promise.all(applications.map(deleteApp))
  console.log('Disposable verification accounts and basket data cleaned up.')
}
