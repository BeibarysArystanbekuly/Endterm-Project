// Reproduces shopping confirmation against local Auth/Firestore emulators.
import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore/lite'
import { readFile } from 'node:fs/promises'
import * as baskets from '../src/services/baskets.js'
import * as shopping from '../src/services/shopping.js'
import { getPriceBook } from '../src/api/priceApi.js'
import { compareBasket } from '../src/services/shoppingModel.js'

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) throw new Error('Run through firebase emulators:exec --only auth,firestore --project demo-basketwise-task3')
const app = initializeApp({ projectId: 'demo-basketwise-task3', apiKey: 'emulator-only-key' })
const auth = getAuth(app)
connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`)
const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':')
connectFirestoreEmulator(getFirestore(app), host, Number(port))
const { user } = await createUserWithEmailAndPassword(auth, 'rule-test@example.com', 'Test-only!123')
const seed = JSON.parse(await readFile(new URL('../src/api/products.seed.json', import.meta.url), 'utf8'))
await baskets.createBasket(user.uid, { name: 'Emulator shopping test' }, 'basket-rule-test')
await baskets.updateBasket(user.uid, 'basket-rule-test', { type: 'add', product: seed.products[0], quantity: 1 }, 'add-rule-test')
const basket = (await baskets.listBaskets(user.uid))[0]
const settings = { travelPerStore: '0', maxAgeDays: 0 }
const comparison = compareBasket(basket, await getPriceBook(basket.items.map((item) => item.productId)), settings)
const option = comparison.options.find((record) => record.optionId === comparison.bestId)
await shopping.saveShoppingPlan(user.uid, basket.id, { ...settings, basketRevision: basket.revision, optionId: option.optionId, fingerprint: option.fingerprint }, 'plan-rule-test')
await Promise.all([shopping.confirmPurchase(user.uid, basket.id, 'plan-rule-test'), shopping.confirmPurchase(user.uid, basket.id, 'plan-rule-test')])
await shopping.confirmPurchase(user.uid, basket.id, 'plan-rule-test')
console.log('Emulator purchase confirmation passed.')
