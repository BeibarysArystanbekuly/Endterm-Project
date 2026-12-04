# BasketWise

BasketWise is a React application for planning supermarket shopping trips. Build a basket, compare its complete cost across stores, include the cost of travel, save a shopping plan, and record purchases to understand your spending.

**Live application:** [endterm-project-c0b1a.web.app](https://endterm-project-c0b1a.web.app)

Product information comes from Open Food Facts. The initial catalog contains **100 products and 300 fictional KZT price observations across three demonstration stores**. These prices are examples, not live supermarket offers. Recording a purchase saves a personal record; it does not place an order or take payment.

## Implemented features

| Area | What is implemented |
| --- | --- |
| Product catalog | Separate list and detail requests; barcode, name and brand search; seven filters; six sort options; pagination with configurable page size. |
| Search and navigation | Debounced search, URL query parameters, preserved filters after refresh/Back/Forward, request deduplication and protection against stale responses. |
| Product imports | Open Food Facts barcode lookup, preview before import, duplicate detection and browser-local persistence. |
| Private baskets | Create, read, edit and delete baskets; optional budget and notes; add/remove products and change whole-package quantities. |
| Trip comparison | Complete single-store options and an optimized split-store option, including a flat travel estimate per visited store. Missing prices remain visibly incomplete. |
| Saved plans and purchases | Price/quantity/store snapshots, stale-plan detection, explicit purchase confirmation, transactional updates and duplicate-confirmation protection. |
| Purchase history | Account-specific records that survive logout/login and deletion of the original basket. Purchased baskets are read-only. |
| Shopping dashboard | Six calculated statistics, store/category cost breakdowns, date/store filters and links to products and purchase records. |
| Authentication | Email/password signup and login, Google sign-in, logout, persistent sessions, protected routes and owner-only database rules. |
| Profile | Compact account/activity view, hidden internal UID, profile-picture upload/preview/removal and persistent account-specific pictures. |
| Password changes | Current-password verification, new-password confirmation and shared signup complexity rules; Google-only accounts link to Google security settings. |
| PWA | Installable manifest, versioned service worker, cached shell and public content, standalone offline page, offline-only recovery notice and an Update now flow. |
| Interface | Red-and-cream theme, self-hosted fonts, relevant stock photography, responsive layouts from 320px, keyboard navigation and visible form feedback. |

### Main workflow

1. Browse Products and sign in or create an account.
2. Create a basket, add products, set package quantities and optionally enter a budget.
3. Open **Compare shopping options**, enter a travel cost and select a price-observation age.
4. Choose a complete option and save the shopping plan.
5. Review the saved snapshot and explicitly confirm **Record purchase**.
6. View the purchase history and shopping dashboard.

## Technology

- React 19, React Router 7 and Vite 8.
- React Context for authentication and shared basket state; custom hooks for fetching, debounce and shopping workflows.
- Firebase Authentication and Cloud Firestore Lite for persistent private data.
- An asynchronous, extended Fake API for the product catalog and seeded prices.
- Open Food Facts v3 for external barcode lookups.
- Firebase Hosting for the public HTTPS deployment.
- Vitest, React Testing Library, Node's test runner and Playwright for verification.

There is no separate application server to run. The catalog API executes in the browser, Firebase provides the deployed account/database services, and public compatibility JSON files are served by Hosting.

## Local setup

### Prerequisites

- Node.js **22.12 or newer** and npm.
- A Firebase project with a registered web application.
- Firebase CLI for deploying Hosting or database rules.
- Microsoft Edge for the browser tests as currently configured. Other installed Playwright channels can be selected through `PLAYWRIGHT_CHANNEL` in the Playwright configuration; the standalone live UI scripts currently launch Edge directly.

### 1. Install the project

```sh
git clone https://github.com/BeibarysArystanbekuly/Endterm-Project.git "Endterm Project"
cd "Endterm Project"
npm ci
```

If the repository is already checked out, start in its root directory and run `npm ci`.

### 2. Configure Firebase

In the Firebase console for the project you will use:

1. Register a web app and obtain its web configuration.
2. Enable **Email/Password** and **Google** under Authentication sign-in providers.
3. Add `localhost` and your deployed hostname to Authentication's authorized domains as appropriate.
4. Create the **`(default)` Cloud Firestore database**.
5. Deploy this repository's `firestore.rules` before using private baskets or profile pictures. The rules command is shown under Deployment below.

The existing deployment uses project `task-6-b7966`; its Firestore database is in `europe-west3`. A different project must use its own web configuration and Hosting target mapping.

### 3. Set environment variables

Copy the template to `.env.local`:

```powershell
Copy-Item .env.example .env.local
```

On macOS/Linux, use `cp .env.example .env.local`. Replace the placeholders with your Firebase web-app values before starting Vite.

| Variable name | Purpose |
| --- | --- |
| `VITE_FIREBASE_API_KEY` | Firebase web API key. |
| `VITE_FIREBASE_AUTH_DOMAIN` | Authentication domain, such as `your-project.firebaseapp.com`. |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project ID. |
| `VITE_FIREBASE_STORAGE_BUCKET` | Bucket name included in the Firebase web configuration. The current avatar implementation uses Firestore, not Cloud Storage. |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Messaging sender ID from the web configuration. |
| `VITE_FIREBASE_APP_ID` | Registered Firebase web-app ID. |

These are browser-client configuration values: `VITE_` variables are included in the build. Backend access is enforced through Authentication and `firestore.rules`. Keep `.env.local` out of version control; it is already gitignored. No Open Food Facts API key or separate backend URL is required.

Restart Vite after changing environment variables. Rebuild and redeploy to change the configuration in a published version.

### 4. Run locally

```sh
npm run dev
```

Open the URL printed by Vite. To check the production build and service worker:

```sh
npm run build
npm run preview
```

The service worker registers in production builds, not the Vite development server. Private features still use the Firebase project selected by `.env.local`; a local frontend does not create a local database automatically.

## Pages and routes

Routes use `HashRouter`, so the application URL contains `/#/`.

| Route | Access | Purpose |
| --- | --- | --- |
| `/#/` | Public | Home and workflow introduction. |
| `/#/about` | Public | Project description, data limitations and photo credits. |
| `/#/products` | Public | Searchable/filterable product catalog. |
| `/#/products/:id` | Public | Product details; IDs are barcodes. |
| `/#/login`, `/#/signup` | Public | Authentication; signed-in users are redirected. |
| `/#/baskets` | Authenticated | Basket management. |
| `/#/baskets/:id` | Authenticated | Basket contents and editing. |
| `/#/baskets/:id/compare` | Authenticated | Compare complete shopping options. |
| `/#/shopping-plans/:id` | Authenticated | Review a saved quote and record a purchase. |
| `/#/purchases`, `/#/purchases/:id` | Authenticated | Purchase history and snapshots. |
| `/#/dashboard` | Authenticated | Personal shopping statistics and breakdowns. |
| `/#/profile` | Authenticated | Account information, picture and password controls. |
| `/#/offline` | Public | In-app offline recovery. |
| Unmatched routes | Public | Custom Not Found page. |

`/offline` also serves the standalone offline HTML page. Earlier generic demos remain available at `/#/items`, `/#/items/new`, `/#/items/:id`, `/#/catalog` and `/#/catalog/:id` for compatibility. They are separate from BasketWise's grocery workflow and are absent from the main navigation.

## API documentation

BasketWise combines browser-side asynchronous APIs, an external HTTP API and authenticated Firebase SDK calls. **There is no custom REST endpoint such as `/api/products` or `/api/baskets`.** The interfaces below are the actual implemented data-access contracts.

### Product catalog API

Implementation: [`src/api/productApi.js`](src/api/productApi.js). The UI calls it through [`src/services/products.js`](src/services/products.js), which adds caching, deduplication and import invalidation.

| Function | Input | Resolved result |
| --- | --- | --- |
| `getProducts(query)` | Query string or URL search parameters. | `{ data, total, totalPages, page, limit, facets }`. |
| `getProduct(id)` | An 8–14 digit barcode string. | One product with its price observations and calculated prices. |
| `lookupProduct(barcode)` | Barcode string; exported by the service layer. | Normalized Open Food Facts product for preview. |
| `importProduct(product)` | A validated Open Food Facts product. | `{ product, created }`; existing products return `created: false`. |

Catalog operations return Promises and simulate asynchronous requests with a 120ms delay. Search, filtering and sorting operate over the complete data source **before** pagination. List and detail calls are separate.

#### Catalog query parameters

| Parameter | Supported values / behavior | Default |
| --- | --- | --- |
| `search` | Case-insensitive name, brand or barcode search; trimmed to 160 characters. | Empty |
| `category` | Exact category from the returned facets. | All categories |
| `brand` | Exact brand from the facets; `Unspecified` represents missing brands. | All brands |
| `store` | Store ID: `demo-neighborhood`, `demo-hypermarket` or `demo-budget`. | All stores |
| `minPrice` | Non-negative minimum package price in KZT. | No minimum |
| `maxPrice` | Non-negative maximum package price in KZT. | No maximum |
| `unit` | `g`, `ml` or `unknown`. | All units |
| `freshness` | Maximum observation age in days: `7`, `30` or `90`. | Any date |
| `sort` | `name`, `name-desc`, `price`, `price-desc`, `unitPrice`, `unitPrice-desc`. | `name` |
| `page` | Positive integer; pages beyond the result set are clamped. | `1` |
| `limit` | `10`, `20` or `50`. | `20` |

Store, age and price bounds apply to matching observations. Products without a matching price are excluded when these price filters are active. Unknown prices sort last in either direction. Unit prices are per kg or L; products with unknown package sizes do not receive guessed unit prices.

Example in a browser module under `src/`:

```js
import { getProducts, getProduct, lookupProduct } from './services/products.js'

const result = await getProducts('search=milk&unit=ml&sort=price&page=1&limit=10')
console.log(result.data, result.total, result.facets)

const details = await getProduct('4015600862640')
const preview = await lookupProduct('3017620422003')
// The UI asks the user to confirm before importing the preview.
```

Successful catalog requests are cached in memory for 30 seconds; successful barcode lookups for five minutes. Failed requests are not cached. Imports invalidate catalog caches and persist under the browser key `basketwise-products-v1`. They are device-local and do not modify Open Food Facts or add store prices.

#### Product and price models

| Model | Fields |
| --- | --- |
| Product | `id`, `barcode`, `name`, `brand`, `category`, `quantity`, `unit`, `packageLabel`, `imageUrl`, `source`, `sourceUrl`, `importedAt`, `market`. |
| Product response additions | `prices`, `lowestPrice`, `unitPrice`. |
| Price observation | `id`, `productId`, `storeId`, `amount`, `currency`, `observedAt`, `source`; catalog responses add `storeName`. |
| Store | `id`, `name`. |

`id` and `barcode` are strings. `quantity` is normalized to grams or millilitres; missing quantity/unit values remain null. Observation amounts are package prices in KZT. Source dates and demo observations are stored in [`src/api/products.seed.json`](src/api/products.seed.json).

### Open Food Facts HTTP API

Barcode lookup requests:

```http
GET https://world.openfoodfacts.org/api/v3/product/{barcode}.json?fields=code,product_name,brands,quantity,product_quantity,product_quantity_unit,categories_tags,image_front_small_url
X-User-Agent: BasketWise/1.0 (https://endterm-project-c0b1a.web.app)
```

Requests omit credentials and have a 10-second timeout. The service handles missing products, rate limiting, outages, invalid JSON and network errors. A lookup previews metadata; importing it is a separate action. Open Food Facts supplies product information, not the seeded supermarket prices.

### Price book and comparison

[`getPriceBook(productIds)`](src/api/priceApi.js) returns a Promise resolving to `{ products, prices, stores }` for up to 100 requested barcode IDs. It reads the separate seeded price resource.

[`compareBasket(basket, book, settings)`](src/services/shoppingModel.js) is a synchronous calculation, not an HTTP request. Settings are:

| Setting | Values | Default |
| --- | --- | --- |
| `travelPerStore` | Non-negative KZT amount with up to two decimals; maximum 1,000,000 KZT. | `"0"` |
| `maxAgeDays` | `7`, `30`, `90`, or `0` for any past date. | `30` |

The result is `{ options, bestId, baselineMinor, asOf }`. Each option describes its stores, priced lines, missing products, coverage, product subtotal, travel, total, budget difference and savings.

Comparison rules:

- Use the latest eligible observation for each product/store; future and expired observations are excluded.
- Compare complete single-store trips and store subsets for a split-store option. The algorithm supports up to eight stores; the demo has three.
- Charge travel once per store actually visited. This is a flat estimate, not a distance or route calculation.
- Calculate monetary totals in integer tiyn (`100 tiyn = 1 KZT`).
- Compare savings against the cheapest complete single-store trip, including travel. Negative savings mean an additional cost; a missing baseline remains unavailable.
- Do not save incomplete baskets as complete plans.

### Private basket and shopping API

These are authenticated Firestore SDK services, not public HTTP endpoints. `uid` must match the current Firebase user; deployed rules enforce ownership independently of React's route protection.

| Module | Function | Effect / result |
| --- | --- | --- |
| [`baskets.js`](src/services/baskets.js) | `listBaskets(uid)` | Read the owner's baskets. |
| | `createBasket(uid, values, operationId)` | Create a basket and return its ID. |
| | `updateBasket(uid, id, change, operationId)` | Edit metadata or entries transactionally. |
| | `deleteBasket(uid, id)` | Delete a basket; purchase history is preserved. |
| [`shopping.js`](src/services/shopping.js) | `saveShoppingPlan(uid, basketId, selection, operationId)` | Revalidate and save a quote snapshot; return the plan ID. |
| | `getShoppingPlan(uid, id)` | Read one saved plan. |
| | `confirmPurchase(uid, basketId, planId)` | Atomically create a purchase and mark the basket purchased; return the purchase ID. |
| | `listPurchases(uid)` | Read history ordered by purchase time. |
| | `getPurchase(uid, id)` | Read one immutable purchase snapshot. |

`values` contains `name`, optional `budget` and optional `notes`. Basket names are 1–80 characters, notes up to 1,000 characters, budgets 0–1,000,000,000 KZT, and quantities 1–999 whole packages. A basket supports up to 100 distinct products.

Supported `change` objects:

```js
{ type: 'details', values: { name: 'Weekly groceries', budget: 20000, notes: '' } }
{ type: 'add', product, quantity: 2 }
{ type: 'quantity', productId: '4015600862640', quantity: 3 }
{ type: 'remove', productId: '4015600862640' }
```

A plan `selection` contains `basketRevision`, `optionId`, `fingerprint`, `travelPerStore` and `maxAgeDays` from the comparison. Saving rechecks the current basket revision and recomputes the quote. Editing a draft basket invalidates its saved-plan pointer.

Use a unique operation ID for each intended create/update/save action and reuse that ID when retrying the same action. The UI's `useBasketAction` handles this. Basket operations retain recent IDs to deduplicate retries. The plan ID also serves as the purchase ID, preventing repeated/concurrent confirmations from creating duplicate purchases.

Purchase confirmation is an explicit UI action. Afterward the basket cannot be edited, and its saved quote and purchase snapshot cannot be updated.

### Authentication and profile API

[`AuthProvider`](src/context/AuthProvider.jsx) exposes `signup(email, password)`, `login(email, password)`, `loginWithGoogle()`, `logout()` and reactive session/loading/error state through `useAuth`. Sessions use Firebase browser-local persistence.

Signup requires a valid email, matching confirmation, and at least eight characters with a number and a non-whitespace special character.

[`changeOwnPassword(current, next, confirmation)`](src/services/passwords.js) reauthenticates the current email/password user before calling Firebase's password update. The new password must meet the shared signup policy, match its confirmation and differ from the current password. Google-only users manage their password through Google. Passwords are not written to Firestore or app storage.

[`profilePhoto.js`](src/services/profilePhoto.js) exposes:

| Function | Result |
| --- | --- |
| `getProfilePhoto(uid)` | `{ exists, photoData }`. |
| `saveProfilePhoto(uid, photoData)` | Persist a bounded JPEG data URL or `null` for removal; return `{ exists: true, photoData }`. |

Picture uploads accept JPG, PNG or WebP files up to 5 MB and 25 megapixels. The browser prepares a centered 256×256 JPEG and limits the stored data URL to 90,000 characters. Users review the crop before saving. An absent profile record can use an HTTPS provider photo; explicit removal does not restore it automatically.

### Error handling

The asynchronous APIs reject their Promises on validation, storage or network failures. Missing catalog products and saved shopping records use `error.status = 404`. Firebase operations expose Firebase error codes, which the UI translates into recovery messages. Components display loading, empty, error and success states; data-fetching hooks discard responses belonging to an older request or account.

### Compatibility HTTP resources

The older, read-only sample catalog has real static HTTP resources:

| Method | Resource | Response |
| --- | --- | --- |
| `GET` | `/api/public/items.json` | `{ data, total }` for four fictional sample items. |
| `GET` | `/api/public/items/{id}.json` | A single sample item; IDs `1`–`4`. |
| `GET` | `/connection-check.json` | Reachability probe with `app: "endterm-project"` and `status: "ok"`. |

These sample JSON files are separate from the 100-product grocery catalog. The legacy editable collection uses [`fakeApi.js`](src/api/fakeApi.js) and [`service.js`](src/services/service.js), with browser-local CRUD. Its artificial delay/failure configuration lives in `src/api/settings.js` and does not control the BasketWise product API.

## Persistence and privacy

| Data | Location | Behavior |
| --- | --- | --- |
| Seed products/prices/stores | `src/api/products.seed.json` | Bundled public demonstration data. |
| Imported products | Browser `localStorage`, `basketwise-products-v1` | Device-local public catalog additions. |
| Authentication session | Firebase-managed browser persistence | Restored by the auth provider. |
| Baskets | `basketwiseUsers/{uid}/baskets/{id}` | Owner-only transactional CRUD; metadata, item snapshots, status, revision and retry IDs. |
| Shopping plans | `basketwiseUsers/{uid}/shoppingPlans/{id}` | Owner-only snapshots of products, quantities, stores, observations, costs, budget and baseline. |
| Purchases | `basketwiseUsers/{uid}/purchases/{id}` | Owner-only plan snapshot and purchase timestamp. |
| Profile picture | `basketwiseUsers/{uid}/profile/main` | Owner-only `ownerId`, `schemaVersion`, nullable `photoData`, server `updatedAt`. |

Private records use Firestore Lite with memory-only application state. They are not persisted to app `localStorage` or the service-worker caches. Account changes clear displayed private data and pending profile previews. Firestore rules validate ownership, document structure, timestamps and allowed transitions. Internal UIDs remain identifiers used by these rules; they are hidden from the normal profile UI.

Basket reads normalize their timestamps to ISO strings. Plan/purchase records retain Firestore timestamps, which the UI formats with `toDate()`.

## Dashboard calculations

The dashboard derives its values from the current owner's actual stored baskets and purchase snapshots:

1. Recorded trips.
2. Total recorded cost, including travel.
3. Packages purchased.
4. Travel cost.
5. Net savings against available single-store baselines.
6. Current draft baskets.

Store and category breakdowns sum **product cost only**. Purchase filters use `period=7|30|90` and `store=<id>` in the URL; an omitted period means all time. Dates use inclusive UTC calendar days. A store filter selects whole trips visiting that store, so totals still include the other stores and travel from those trips. The current draft count is independent of purchase filters.

Calculations are in [`shoppingDashboard.js`](src/services/shoppingDashboard.js); fetching and derived state are handled by `useShoppingDashboard`.

## PWA and offline behavior

The production build generates a versioned `dist/sw.js` from [`pwa/sw.js`](pwa/sw.js). It precaches the app shell, lazy page chunks, icons, self-hosted fonts, About photos and offline page.

| Content / operation | Offline behavior |
| --- | --- |
| Application shell and bundled product catalog | Available after a successful service-worker installation. |
| Imported public product metadata | Available on the browser where it was saved. |
| Compatibility public HTTP JSON | Network-first, with a bounded saved-data fallback for previously fetched entries. |
| External product photos | May be unavailable; the UI provides an image fallback. |
| Sign-in, signup, password changes and external barcode lookups | Require a connection. |
| Private baskets, plans, history, dashboard and photo synchronization | Require a connection; no private offline database cache is enabled. |

The dedicated `/offline` page offers Retry Connection and a link to saved products. Normal pages show connection recovery information only when offline, near the footer.

Install through a supported browser's **Install app** or **Add to Home Screen** control. New service workers wait for the in-app **Update now** action or the normal browser activation lifecycle. Save unfinished edits before applying an update; controlled app tabs reload onto the matching new shell. Authentication persistence and browser-local imports are preserved.

## Project structure

```text
src/
  api/          Product/price Fake APIs, schemas, seed and compatibility data
  components/   Reusable navigation, forms, cards, profile and recovery UI
  context/      Authentication and shared basket state
  hooks/        Debounce, query handling, fetching and business workflow hooks
  layouts/      Shared routed application layout
  pages/        One component per page, loaded lazily where appropriate
  services/     Firebase access, caching, calculations and persistence
  styles/       Shared theme and page/component styles
  utils/        Small validation and error-formatting helpers
public/         Manifest, icons, fonts, stock photos and standalone offline page
pwa/            Service-worker source template
scripts/        Public JSON build plugin, worker builder and deployment verifier
tests/          Unit, integration, PWA, responsive and manual live checks
firestore.rules Owner-only database rules and document validation
firebase.json   Hosting configuration and database rules location
.firebaserc     Existing project and Hosting target mapping
.env.example    Required Firebase environment variable names
```

## Commands and verification

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite development server. |
| `npm run build` | Production bundle plus generated service worker in `dist`. |
| `npm run preview` | Serve the production build locally. |
| `npm run lint` | ESLint checks. |
| `npm test` | Node PWA/async checks and the Vitest suite. |
| `npm run test:mobile` | Playwright checks against a local production preview. |
| `npx playwright test --config playwright.deployed.config.js` | Browser acceptance checks against the public HTTPS site. |
| `node scripts/verify-deployment.mjs` | Compare every local build file with the deployed file by SHA-256 and check relevant headers. |

Build before running production-preview or deployment-parity checks. The local Playwright configuration starts its own server on port 4173; leave that port free. Its projects cover 320×568, 390×844, 568×320, 844×390 and 1280×800 viewports.

Manual live workflows:

```sh
node tests/live-baskets.mjs
node tests/live-shopping.mjs
node tests/live-shopping-ui.mjs
node tests/live-profile-ui.mjs
node tests/live-password-ui.mjs
```

These scripts use `.env.local`, create disposable Firebase accounts/records and remove their own test data afterward. They currently contain a project-ID guard for `task-6-b7966`; adapt that guard before testing another Firebase project.

`BASKETWISE_TEST_ORIGIN` changes the frontend origin used by live UI checks, the deployed Playwright configuration and the deployment verifier. It does **not** change the Firebase backend selected by `.env.local`. The default frontend is the public BasketWise site. The deployed browser suite allows one reported retry; its service-worker update test uses an isolated local two-version fixture instead of changing production.

For an isolated Auth/Firestore transaction check, install a Java version supported by your Firebase CLI and run:

```sh
firebase emulators:exec --config firebase.emulators.json --only auth,firestore --project demo-basketwise-task3 "node tests/emulator-shopping.mjs"
```

Screenshots, traces and JSON reports are written under gitignored `test-results`. Detailed outcomes, dates and test limitations are in [ACCEPTANCE.md](ACCEPTANCE.md).

## Deployment

Install the Firebase CLI if needed and authenticate:

```sh
npm install -g firebase-tools
firebase login
```

The repository already maps Hosting target `endterm-project` to site `endterm-project-c0b1a` in project `task-6-b7966`. For a maintainer with access to that project:

```sh
npm run build
firebase deploy --project task-6-b7966 --only firestore:rules,hosting:endterm-project
```

To deploy a separate copy, create or select a Hosting site in your Firebase project, configure that project's web environment values, and map the existing target name to your site:

```sh
firebase target:apply hosting endterm-project YOUR_HOSTING_SITE_ID --project YOUR_FIREBASE_PROJECT_ID
npm run build
firebase deploy --project YOUR_FIREBASE_PROJECT_ID --only firestore:rules,hosting:endterm-project
```

Configure the deployed hostname as an Authentication authorized domain. Firebase Hosting serves `dist` over HTTPS, including the public JSON assets and SPA fallback. There is no localhost-only API dependency in the deployed workflow.

The application is branded **BasketWise**. The repository/package name and Firebase infrastructure keep their existing **Endterm Project** identifiers.

## Current limitations

- Store names and KZT prices are fictional; there is no live retailer-price feed, receipt extraction, checkout or payment processing.
- Product imports are local to one browser, do not sync to an account and do not acquire prices automatically. The current UI does not add new store price observations.
- Demo prices are dated **1 December 2026**. As they age, freshness filters can exclude them. For a seed-data demonstration, the comparison's **Any past date** setting keeps older observations eligible.
- Travel is one user-entered estimate per visited store, not a map-based itinerary.
- Private operations require connectivity. Previously cached public content is the supported offline workflow.
- Layout and PWA checks use browser emulation; physical-device/native-install testing is documented separately in the acceptance report.

## Data and visual credits

- Product metadata: [Open Food Facts](https://world.openfoodfacts.org/), under ODbL; product images under CC BY-SA. See the [source terms](https://world.openfoodfacts.org/terms-of-use) and source links in product details.
- About stock photos: Kampus Production, Mike Jones and PNW Production on Pexels. Original photo links and the [Pexels License](https://www.pexels.com/license/) are recorded in [`public/images/about/credits.json`](public/images/about/credits.json) and linked on the About page.
- Typography: DM Sans and Bricolage Grotesque, self-hosted with their SIL Open Font License files in [`public/fonts`](public/fonts).
- The Home grocery illustration is a native SVG component in the repository.
