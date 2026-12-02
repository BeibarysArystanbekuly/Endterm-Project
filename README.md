# Endterm Project

A React collection manager with reusable item cards, asynchronous CRUD, search,
category/status/priority filters, sorting, pagination, and seven-field item details.
The fake API persists changes in localStorage and
simulates loading delays and occasional failures; failed requests can be retried.

## Development

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
npm run build
npm run preview
npm run lint
npm test
```

## PWA installation

`public/manifest.json` defines Endterm Project's name, root start URL and scope,
standalone display, theme/background colors, and 192x192 and 512x512 PNG icons.
The 512x512 icon also supports maskable display; its artwork stays inside the
central safe area. `index.html` links the manifest, favicon, and an Apple
home-screen icon. Vite copies these public assets into `dist` when building.

Build and deploy to the existing Firebase Hosting target over HTTPS:

```sh
npm run build
firebase deploy --only hosting:endterm-project
```

In a supported browser, open the deployed app and use the address-bar install
control or browser menu's **Install app** option. On iOS, use Safari's Share menu
and **Add to Home Screen**, enabling **Open as Web App** if offered.
Installation launches Endterm Project in a standalone window. Browser installation
promotion depends on browser support and engagement rules.

For local verification, use `npm run dev` or `npm run preview` on localhost
(ordinary HTTP on a LAN IP does not qualify as a secure origin). In Chromium
DevTools, check **Application > Manifest** for the name, icon previews, start URL,
and installation errors. After deploying, check that `/manifest.json` and all
linked icons return their actual files rather than the SPA HTML fallback.

## Service worker and updates

`npm run build` generates `dist/sw.js` after Vite finishes. Its cache version is
a hash of the worker source and every build file, so changes to HTML, JS, CSS,
icons, or other shell assets create a new version automatically. All application-shell files
(including lazy route chunks), the manifest, icons, and `offline.html` are
precached during installation. Public API JSON and the reachability probe are
excluded from precaching. A failed download rejects installation and keeps
the current version available.

The worker registers only in production (use `npm run build` then
`npm run preview` to test on localhost). It serves the cached HTML and its matching
assets together, allowing public collection routes to work offline after the
first successful installation. If the shell is unavailable and navigation fails,
the cached offline page offers a recovery link. Authentication still requires
network access; authentication, private APIs, Firebase-reserved, and third-party
requests bypass shared runtime caching.

New workers wait instead of taking over immediately. The in-app notification's
**Update now** button sends `SKIP_WAITING`. Activation deletes only older
`endterm-project-shell-*` caches, claims clients, and reloads controlled tabs once so
they load the new HTML and matching chunks. Save unfinished edits before updating.
Collection localStorage and Firebase authentication storage are preserved.
If all app tabs close, a waiting worker can activate through the normal browser
lifecycle without a button click.

Update checks run on registration, when the app returns to the foreground,
on reconnection, and hourly while visible and online. Worker downloads bypass
the HTTP cache, and Firebase revalidates the worker, HTML, and manifest.

To verify an update in a browser: open the production preview, make a visible
change, rebuild, and bring the existing tab into focus. Wait for the notification,
then select **Update now**. Confirm the change appears and old shell caches are
gone under **Application > Cache Storage**. Turn off DevTools' **Update on reload**
and **Bypass for network** options when testing the normal lifecycle. With the
worker active, switch DevTools to Offline and reload or visit an unvisited hash
route to verify precached lazy chunks. No browser-storage clearing is required.

`npm run test:pwa` covers install failure, activation cleanup, offline shell and
fallback responses, request exclusions, and explicit activation. `npm test` also
checks the notification, update discovery, retry, and reload behavior.

## Mobile layouts and verification

The application supports widths from 320px. At 900px and below, the header uses
an accessible Menu button with `aria-expanded` and a controlled navigation region.
Navigation closes after selecting a link, tapping outside, or pressing Escape;
Escape returns focus to the button. Short landscape screens use two menu columns
in normal document flow, so links remain reachable without a fixed overlay.

Cards, filters, authentication forms, collection pagination, dashboard metrics and
breakdowns, profile values, offline messages, and item details reflow at narrow
widths. The app uses cards and definition lists rather than data tables. Long names,
identifiers, and errors wrap; grids can shrink without forcing horizontal scroll.
Buttons and form controls have at least 44px targets, and mobile inputs use 16px
text. Opening details focuses their heading instead of opening the software keyboard.
Rotation preserves the mounted forms and their unsaved values.

Run the browser checks against a production build:

```sh
npm run build
npm run test:mobile
```

Playwright uses the installed Microsoft Edge browser by default. Set
`PLAYWRIGHT_CHANNEL=chrome` to use an installed Chrome browser instead. The suite
starts a local production preview and uses isolated browser contexts with touch
emulation at 320x568, 390x844, 568x320, and 844x390, plus a 1280x800 desktop check.
It checks routes for horizontal overflow, control size and overlap, menu behavior,
search/filter/pagination, create/edit/complete/delete, dashboard links, account
validation, mocked sign-in/profile/logout, and unsaved edits during rotation.
It also disables the browser network to check saved data, the offline page,
Retry Connection, and recovery at each viewport.
Authentication network responses in the sign-in test are fabricated locally; no
real test account is created. Screenshots and failure traces go to ignored
`test-results/`. Browser emulation does not replace physical iOS/Android testing.

## Architecture

- `src/App.jsx`: route definitions and lazy page imports.
- `src/layouts/RootLayout.jsx`: persistent page shell, NavBar, Suspense, and Outlet.
- `src/pages/`: Home, About, Items, Item Details, Dashboard, Login, Signup, Profile,
  and Not Found.
- `src/components/`: reusable navigation, loading state, and item editor.
- `src/hooks/`: URL-backed collection queries and asynchronous list requests.
- `src/services/service.js`: the application API boundary; pages and components
  never import the fake API directly.
- `src/api/`: fake backend, configuration, and seed data.
- `src/styles/`: shared global and responsive application styles.

## API cache

The custom service caches item lists in memory for **30 seconds**, keyed by
search, category, status, priority, sort, page, and page size. Matching requests
share one API call. Expired entries are fetched again on the next read;
**Reload** and **Try again** bypass this memory cache. Dashboard is uncached.

Successful **create, update, complete, and delete** operations invalidate all cached
lists because they can affect filters, ordering, and pagination. Failed mutations
preserve existing entries; failed reads are never cached. Outdated responses cannot
overwrite newer results. The memory cache resets on page reload.

## Offline navigation and connection recovery

`/offline` (also `/offline/` and `/offline.html`) serves the dedicated standalone
recovery page. Firebase rewrites it before the SPA fallback; the service worker
serves its precached HTML directly even without the cached React shell. It has
inline CSS and JavaScript, a **Retry Connection** button, saved-collection link,
and a connection indicator, so it needs no external scripts, fonts, or images.
The in-app equivalent is available at `/#/offline` because the app uses HashRouter.

The application indicator verifies reachability with a five-second, credential-free
request to `/connection-check.json`, validating the response body. Both the worker
and HTTP cache are bypassed; this endpoint is deliberately excluded from precaching.
`navigator.onLine` is only a hint, and a successful real check overrides it. Checks
run on initial subscription, focus/visibility, reconnection, every 30 seconds while
visible, and on Retry. A captive portal, unexpected JSON, server failure, or timeout
does not count as a working connection. The local simulator can still read its
browser-local database when a network probe fails.

Navigation serves the complete cached shell first. If the shell is missing and
network navigation fails, the worker returns the standalone offline page at the
original URL. Route-rendering and lazy-module failures show the in-app recovery
page instead of a blank screen. List/detail requests without an offline snapshot
also show the offline page in their panel. Cached routes and data remain accessible;
offline status alone never redirects the whole app away from saved content.

After a verified reconnection, lists automatically refresh. Failed detail loads and
saved detail snapshots refresh too, except when there are unsaved edits or a pending
save. Retry rechecks the server before reloading a failed page or retrying data.
The standalone fallback resumes its original URL when reachability returns; direct
visits to `/offline` return to the app through Retry. Return URLs are restricted to
the same origin. Stored collection data and authentication sessions are preserved.

Test offline behavior after one successful online installation: open `/offline`,
enable DevTools Network Offline, then reload it. Repeat with a visited `/#/items`
query and detail; cached data should remain usable. An uncached query/detail should
show recovery UI. Reconnect and confirm the indicator changes only after the real
probe succeeds and failed reads recover. Browser cache eviction can remove saved
content; the first-ever visit still requires internet access to install the worker.

## Runtime cache policies

The service worker uses two strategies, with separate bounded caches:

| Data | Strategy | Limit | Expiration |
| --- | --- | --- | --- |
| Public static images, icons, fonts | Cache-first | 60 entries | 30 days |
| Explicitly public HTTP list/details JSON | Network-first, 5-second timeout | 50 entries | 7 days |
| Local collection list/detail snapshots | Provider-first, saved-copy fallback | 50 entries, 2 MiB | 7 days |

Built shell assets remain versioned and precached. Additional static files under
`/assets/`, `/images/`, `/icons/`, and `/fonts/` can enter the static runtime cache
when served with `Cache-Control: public` and a supported image/font extension.
Query-bearing static URLs are excluded to avoid saving signed/private URLs.

HTTP API caching is restricted to same-origin GET `/api/public/items.json` and
`/api/public/items/<positive-id>.json` (extensionless forms are also accepted),
with only the supported list query parameters.
Requests must use `credentials: 'omit'` and contain no authorization, cookie,
API-key, or auth-token headers. Only successful JSON responses explicitly marked
`Cache-Control: public` are stored. Private/no-store/no-cache responses, unsafe
Vary headers, redirects, errors, and HTML SPA fallbacks are rejected. Cached API
responses include `X-Endterm-Project-Data-Source: cache` and their saved timestamp.
Access errors and missing-record responses invalidate the corresponding copy;
network failures, timeouts, and server errors can use an unexpired saved copy.

The **Public demo catalog** at `/#/catalog` uses real HTTP JSON list and detail
endpoints containing fictional, read-only sample entries. The build emits these
files from `publicCatalogData.js`; Vite development/preview and Firebase Hosting
serve them with explicit public-cache headers. The JSON is excluded from shell
precaching: only successfully fetched entries enter the managed runtime cache.
Catalog views label offline copies, handle missing/uncached entries, and refresh
after verified reconnection. The public catalog never includes local collection
records, account information, or authentication credentials.

The editable collection continues to use its localStorage-backed simulator.
`offlineData.js` persists those browser-local list/detail reads separately. When
offline, it returns the matching saved snapshot immediately; online failures can
also fall back. Unvisited/expired requests show the existing retryable error UI.
Both list and detail views label saved fallback data with its timestamp.
Reload retries the provider and removes the label after a successful fresh read.

Collection snapshots live only in the browser's existing localStorage, outside
shared service-worker CacheStorage. They contain collection records, never
authentication responses, credentials, headers, or tokens. Successful mutations
clear all snapshots; a collection revision check prevents another tab's edits
from reviving obsolete data. A 404 or permission error cannot return a stale
record. Storage restrictions, corruption, and quota failures do not break online
reads. Runtime caches survive shell-version updates, with expired entries pruned
on access/activation and oldest entries removed after writes.

To check offline data: visit a list query and an item while online, switch
DevTools Network to Offline, and reload the same hash route. Check the saved-data
notices in the list and editor. A previously unvisited query/item should show a
retryable error. Reconnect and select Reload (or reopen the item) to fetch fresh
data. `npm test` covers persistence, notices, expiration, bounds, mutations,
privacy exclusions, and failure recovery.

The browser acceptance suite in `tests/mobile/pwa-audit.spec.js` checks the
processed manifest and browser installability, actual waiting-worker activation
through **Update now**, old shell-cache removal, and preservation of browser data.
It also verifies real public HTTP list/detail requests in CacheStorage, reading
both with the browser network disabled, failure for an unvisited detail, and
automatic recovery on reconnection. The installability check uses a new isolated
browser profile because browsers prohibit installation in incognito contexts.

## Collection behavior

The items page is a nested layout: `/items/new` and `/items/:id` render in its
Outlet beside the collection. Existing create, update, complete, delete, error,
and retry behavior remains available. Search, sort, page, and page size are URL
parameters, retained when opening and closing an item and using browser history.
Category, status, and priority filters are also synchronized with URL parameters.
The API applies search and all filters before sorting, counting, and paginating.
Changing a filter resets the page; clearing filters preserves sorting and page size.
Item details use the URL ID to load the API record and display its name, description,
category, status, priority, owner, and due date, together with its ID. Back returns
through in-app history (or to the filtered collection for direct entry); All Items
opens the unfiltered list. Loading and retryable failures are separate from missing
items, and superseded detail responses are ignored when the routed ID changes.
The dashboard API calculates total, completed, in-progress, high/urgent-priority,
and completion-rate statistics over the entire filtered collection. Category and
status breakdowns show counts and percentages and link to matching item lists.
Dashboard search and category/status/priority filters update every statistic and
remain in the URL. An alphabetical five-item preview links to item details;
refresh reloads the latest API data. Empty selections and request failures have
recovery actions, and stale dashboard responses are ignored.
Home includes a collection
illustration and navigation links; About describes the project. Login supports
email/password and Google popup sign-in at `/login`. `/signup` provides email,
password, confirmation, and validation. The protected `/profile` page displays the
user's email and UID, with logout. It waits for session restoration before
redirecting signed-out users to `/login`; signed-in users visiting `/login` or
`/signup` are redirected to `/profile`. Other collection pages remain public.
The navigation shows Login/Signup or Profile/Logout based on session state.
Requests disable
the controls while pending and display readable errors with retry support.
Collection data remains local to the browser and is not synced to an account.

## Authentication context

Copy `.env.example` to `.env.local`, enter your Firebase web configuration, and
restart Vite. `src/firebase.js` initializes Firebase Authentication.
`src/main.jsx` wraps the app in `AuthProvider`, which observes Firebase session
changes and removes its listener on unmount.
The provider explicitly enables Firebase's browser local persistence before
restoring the session, so sign-in survives refreshes and browser restarts when
browser storage is available. Persistence setup failures are exposed as errors.

Components import `useAuth` from `src/hooks/useAuth.js` to access `user` (the Firebase
user or `null`), `initializing` (session restoration), `authenticating` (pending
authentication requests), and `loading` (either state). Wait for `initializing`
to become false before treating `user === null` as signed out. The hook must be
used inside `AuthProvider`.

The context also exposes `signup(email, password)`, `login(email, password)`,
`loginWithGoogle()`, and `logout()`. These return Firebase promises; forms should
catch their rejections. `error` contains the latest request or setup error and
keeps its Firebase `code` and `message`. A new request clears the previous error;
`clearError()` dismisses it manually. Failed requests leave the current user intact.
Firebase's `onAuthStateChanged` observer updates the shared user after session
changes, including sign-out in another tab.

## Routes

All pages use `React.lazy` with a shared `Suspense` loading state. A nested
boundary keeps the collection visible while the item details module loads.
Unknown paths show a custom 404 with a Home link. Item IDs must be positive, safe
whole numbers in canonical decimal form: malformed links show an item 404 without
fetching an item. Valid IDs that are absent from the API show Item not found.

| Route | Page |
| --- | --- |
| `/` | Home |
| `/about` | About |
| `/catalog` | Read-only public demo catalog |
| `/catalog/:id` | Public demo entry details |
| `/items` | Items list |
| `/items/new` | Create item |
| `/items/:id` | Item details and editor |
| `/dashboard` | Dashboard |
| `/login` | Login |
| `/signup` | Signup |
| `/profile` | Profile (requires sign-in) |
| `*` | Not Found |

The app uses React Router's HashRouter. Direct links use hash paths such as
`/#/items/1` or `/#/items?search=medic&page=1&limit=5`. In-app Link/NavLink
navigation, nested routes, and browser Back/Forward work without document reloads.

## Verification

See [ACCEPTANCE.md](ACCEPTANCE.md) for the acceptance results, evidence, and public
deployment links.

`npm test` runs the editor's controlled async regression cases and real React
Router integration tests covering direct URLs, remount/refresh behavior, history,
query parameters, 404 handling, CRUD, completion, stale responses, and API storage.


## BasketWise product catalog

`/#/products` provides 100 curated Open Food Facts products tagged for Kazakhstan,
with separately fetched details at `/#/products/:barcode`. The source snapshot was
retrieved on 2 December 2026. Product data is ODbL, images CC BY-SA. Attribution and
links to the original product records are shown in the application.

`src/api/products.seed.json` also contains 300 explicitly fictional KZT price
observations across three fictional demonstration stores, dated 1 December 2026.
They are independent of Open Food Facts product metadata. Unknown package sizes
remain null and cannot produce unit prices. Open Prices is not used as a live
provider because its availability and Kazakhstan coverage remain unverified.

`src/api/productModel.js` documents product and price schemas. `productApi.js`
is the asynchronous extended Fake API. It filters the complete catalog before
sorting, counting and pagination. Query parameters are `search`, `category`,
`brand`, `store`, `minPrice`, `maxPrice`, `unit`, `freshness`, `sort`, `page`, and
`limit`. Sorting supports name, package price and unit price in both directions.
Unknown prices sort last. Price filtering applies to matching store observations.
Unit prices are per kg or L; compare products within the same unit.

`src/services/products.js` deduplicates requests, caches successful responses,
and performs explicit Open Food Facts v3 barcode lookups with a browser-compatible
X-User-Agent. Imports require preview and confirmation. They persist in the
browser under `basketwise-products-v1` and do not create records on Open Food Facts.
They have no prices until observations are supplied. These public catalog imports
are device-local; private account baskets use Firestore as described below.

The catalog search is debounced, URL-driven and protected against stale responses.
The product seed and saved imports work offline once the PWA shell is cached.
External product lookups require connectivity; missing remote images show a fallback.


## Private baskets

`/#/baskets` and `/#/baskets/:id` require Firebase Authentication. Basket documents
are stored in `basketwiseUsers/{uid}/baskets/{basketId}` in the project's default
Standard Firestore database, located in `europe-west3`. The deployed `firestore.rules`
restrict reads, queries, writes and deletes to the authenticated owner and validate
metadata, revision numbers, timestamps, and collection size limits.

`src/services/basketModel.js` defines Basket v1 validation and item snapshots.
Each basket has a name, optional KZT budget and notes, product entries, ownership,
schema version, timestamps and revision. Quantities count whole packages (1?999),
with at most 100 different products. Basket transactions preserve concurrent
changes and remember the last 50 operation IDs to deduplicate recent retries.

Private records use Firestore Lite with online reads and memory-only UI state.
They are cleared from the displayed state on logout/account changes and are never
stored in browser localStorage or service-worker caches. The public catalog keeps
its existing offline support. Use Refresh baskets to see changes from another client.

Deploy rules with `firebase deploy --only firestore:rules --project task-6-b7966`.
`npm test` includes validation and account-state regression checks. The explicit
manual scripts `node tests/live-baskets.mjs` and `node tests/live-baskets-ui.mjs`
verify the deployed backend/security and browser workflow using disposable accounts
and baskets, which they remove afterward. The UI script defaults to the live site;
set `BASKETWISE_TEST_ORIGIN` to use a frontend preview with the same deployed backend.

## Shopping comparisons and purchase history

From a draft basket, choose **Compare shopping options**. BasketWise compares
complete single-store trips and the cheapest split-store trip, including a user
entered travel cost charged once per store actually visited. Totals use integer
tiyn (100 per KZT). Missing or expired prices are shown as incomplete coverage;
partial totals cannot be saved as complete shopping plans. The budget and savings
use the same travel assumptions; savings compare against the cheapest complete
single-store trip. All seeded prices and stores are fictional demonstrations.

Saved quotes live in `basketwiseUsers/{uid}/shoppingPlans/{planId}` and preserve
product, package, store, observation date, price, quantity, travel and total
snapshots. Editing the basket invalidates its current plan. Recording a purchase
requires explicit confirmation and atomically creates
`basketwiseUsers/{uid}/purchases/{planId}` while marking the basket purchased.
Repeated and concurrent confirmations resolve to one record. Purchased baskets
cannot be edited; removing a basket preserves its purchase history. The saved
plan and purchase snapshots cannot be updated. No payment is taken.

Routes `/#/shopping-plans/:id`, `/#/purchases` and `/#/purchases/:id` require login.
These private records require connectivity and follow the same owner-only and
account-change isolation rules as baskets. Public catalog PWA support remains
available offline.

`npm test` covers comparisons, money precision, missing observations, stale dates,
snapshot preservation, ambiguous transaction recovery and account-state changes.
Explicit manual checks use disposable records and remove them afterward:

- `node tests/live-shopping.mjs`: deployed database transactions and security.
- `node tests/live-shopping-ui.mjs`: desktop/mobile browser flow; accepts
  `BASKETWISE_TEST_ORIGIN` to test a local preview against deployed Firebase.
- `firebase emulators:exec --config firebase.emulators.json --only auth,firestore --project demo-basketwise-task3 "node tests/emulator-shopping.mjs"`:
  isolated transaction and simultaneous-confirmation verification.

## BasketWise dashboard and application identity

`/#/dashboard` is authenticated and uses the current owner's complete Firestore
purchase history and baskets. Six calculated statistics show recorded trips,
total quoted cost including travel, packages, travel cost, net savings against
available single-store baselines, and current draft baskets. Net savings can be
negative; trips without a complete baseline are excluded from this metric. Draft
basket count is current and independent of the purchase filters.

The store and category breakdowns sum product costs only. Purchase-period filters
use inclusive UTC calendar days; the store filter selects whole trips visiting
the chosen store. It includes the full product and travel cost of those trips.
`period=7|30|90` and `store=<id>` are URL parameters preserved through refresh and
browser history. Store breakdowns filter the dashboard; category breakdowns open
matching products; recent purchases link to their immutable records. Calculations
are in `src/services/shoppingDashboard.js` and fetching/state is in
`src/hooks/useShoppingDashboard.js`. No private dashboard data is cached offline.

Home, About, navigation, login, profile links, offline recovery, app metadata and
icons now describe BasketWise. The GitHub repository and Firebase hosting target
retain their Endterm Project identifiers. The earlier generic `/items` and
`/catalog` demos remain accessible by direct URL for compatibility with existing
browser-local data, but are absent from the main navigation.

Signup validates email, matching confirmation and a password with at least eight
characters, one ASCII digit and one non-whitespace special character. Login keeps
working for existing accounts. This is application form validation; Firebase
Authentication handles credentials and sessions.

`npm test` includes money aggregation, period boundaries, whole-trip filtering,
zero/missing baselines, URL refresh/history, error recovery and account isolation.
`node tests/live-shopping-ui.mjs` also verifies signup validation, exact dashboard
totals against a real saved purchase, category links, mobile layout and logout.

## Final deployed verification

Run `npm test` and `npm run build` for the regression suite and production build.
`npx playwright test --config playwright.deployed.config.js` runs the browser
acceptance checks directly against the public HTTPS deployment at all five
configured viewport sizes. One automatic retry is allowed for transient public
network failures; the JSON report retains retry results. No localhost app server
is started. Set
`BASKETWISE_TEST_ORIGIN` to audit another public HTTPS deployment. The service
worker update test deliberately uses an isolated two-version fixture instead of
changing production; the other PWA checks use the deployed origin.

`node tests/live-baskets.mjs` and `node tests/live-shopping.mjs` verify real
Firebase ownership rules and transactions using disposable accounts. Run
`node tests/live-shopping-ui.mjs` for real browser account switching, direct
private URLs, private-cache exclusion, failure/retry handling, independently
calculated store and split-trip totals, and private views at all five sizes.
It removes the accounts and records it creates.

Failure checks deliberately simulate third-party 503/429/404 responses, network
failure, timeout and malformed JSON in isolated browser contexts. They also delay
the Login module to check the loading indicator. The private workflow injects a
failed write and a read outage, then verifies recovery against real Firebase.
These checks never change production service availability or security rules.

`node scripts/verify-deployment.mjs` checks SHA-256 equality for every file in the
local `dist` against HTTPS, along with service-worker/public API response headers.
Ignored `test-results` files hold browser reports, traces, screenshots and the
deployment hash report. See `ACCEPTANCE.md` for the final outcomes and limits.
