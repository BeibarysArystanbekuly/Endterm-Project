# BasketWise acceptance verification

## Profile password changes - 4 December 2026

The profile now offers Change password in a native modal dialog, leaving the
normal profile layout compact. Email/password users enter their current
password, a different new password and matching confirmation. The same minimum
8 characters, one digit and one special character policy is shared with signup.
Firebase verifies the current credentials before the password update. A
mid-request account switch prevents updating a different user. Google-only
accounts get a link to Google security settings instead of a Firebase password
form.

All 204 regression checks passed (179 Vitest, 21 PWA/offline, 4 async). New tests
cover policy, verification-before-update, wrong-password errors, account changes,
Google-only accounts, pending controls and clearing secrets on cancel/success.
The disposable-account browser flow passed against the preview and deployed
HTTPS site: mismatches and wrong current passwords were rejected, the old
password stopped working after the update, the new password logged into the
same UID, fields were cleared, plaintext passwords were absent from localStorage,
and the dialog fit five screen sizes. Its account was deleted after testing.
All 69 deployed files match the tested build by SHA-256.

Reproduce with `node tests/live-password-ui.mjs`. Screenshots are in ignored
`test-results/password`. A real Google-account popup flow and physical devices
were not exercised. Passwords are not saved to Firestore or application logs.


## About-page stock imagery - 4 December 2026

Added three illustrative Pexels photos that match the product workflow: a
shopper planning with a phone and red basket, fresh groceries, and unpacking a
shopping trip at home. Photographer/source credits appear on the page and in
`public/images/about/credits.json`. Images are optimized, hosted locally, and
included in the offline application cache. Existing demo-price, product-source
and online/offline explanations are preserved.

The 28 shared-route regression checks passed. All three images loaded without
horizontal overflow at 320x568, 390x844, 568x320, 844x390 and 1440x1000. Desktop
and mobile screenshots were inspected. The final HTTPS site also passed mobile
image-loading and offline reload checks. An initial five-second image-loading
assertion timed out on the public network; the check passed with a realistic
network timeout. All 68 deployed files match the tested build by SHA-256.

Screenshots are in ignored `test-results/about-stock`. No shopping, profile,
authentication or persistence behavior was changed.


## Compact profile and photo editing - 4 December 2026

Deployed a compact profile card with account information, photo controls,
shopping counts and shortcuts. The internal Firebase UID is no longer displayed.
No vertical scrolling was needed at 1280x720, 1440x900 and 390x844 in the real
browser workflow. The page also had no horizontal overflow at 320x568 and
568x320; small or short viewports retain natural scrolling rather than clipping
content.

Photo selection, centered square preview, save, removal and fallback initials
work on the public HTTPS deployment. Uploaded JPG/PNG/WebP files are normalized
to a 256x256 JPEG, persisted in an owner-only bounded profile document, and
remain available after refresh and logout/login. Removal remains removed after
refresh. Provider photos can appear before a custom preference has been saved.

All 197 regression checks passed (172 Vitest, 21 PWA/offline, 4 async). The
explicit live profile workflow passed on the preview and final HTTPS site:
photo upload/normalization, refresh, account switching, absence of uploaded
photos in localStorage, persisted removal, and Firestore denials for guests,
other accounts, owner spoofing, invalid image types and oversized payloads.
Disposable test accounts and profile documents were removed afterward. All 63
deployed files match the tested build by SHA-256.

Screenshots: ignored `test-results/profile/profile-desktop.png` and
`profile-mobile.png`. Reproduce the real-account flow with
`node tests/live-profile-ui.mjs`. Physical devices were not tested.


## Visual refresh - 4 December 2026

Deployed the design-only cherry-red / warm-cream theme with DM Sans body text,
Bricolage Grotesque headings, rounded cards, red app icons and a native SVG
grocery illustration. Fonts and their OFL licenses are self-hosted and precached.
The persistent connection header is removed; an offline-only recovery notice
sits near the footer, in normal flow so it cannot cover shopping controls.

Validation: all 192 existing regression checks passed. The 25 selected responsive,
navigation, product-filter, installability and offline browser checks passed
across five viewports after correcting an initial floating-notice overlap on
short landscape screens. A mocked authenticated dashboard visual fixture also
fit all five viewports without accessing or changing real accounts or records.
Desktop/mobile Home, Products, Login and About screenshots were inspected.

Live HTTPS verification confirmed the red theme and metadata, both locally
loaded fonts, the absent online header, offline font and catalog/detail loading,
and reconnection. All 62 deployed files match the tested build by SHA-256.
Screenshots are saved under ignored `test-results/red-design`.

No shopping calculations, data models, authentication behavior, routing or
persistence were changed. Physical-device testing was not performed.


## Task 5 - Final verification, 2 December 2026

Verified application: https://endterm-project-c0b1a.web.app

| Area | Result | Evidence |
| --- | --- | --- |
| Account isolation | Pass | Deployed Firebase rules reject guest and cross-account basket/plan/purchase reads and writes, owner spoofing and forged transitions. Browser account switching cannot expose the other account's direct record URLs or dashboard. Private records were absent from service-worker Cache Storage and localStorage. |
| Calculations | Pass | An independent exhaustive product-to-store assignment calculation matched the deployed single-store and recommended split-store totals. Saved travel, budget difference, savings, quantities, purchase snapshots and dashboard costs matched. Concurrent/repeated confirmation creates one purchase. |
| API failures and recovery | Pass | Isolated browser interception verifies 503, 429, 404, disconnected, timeout and malformed-JSON responses; the same barcode can then succeed. Failed Firestore writes retain inputs and retry without duplication. Read outages show an error rather than zero statistics and recover on retry. A real, unmocked Open Food Facts lookup for 3017620422003 returned HTTP 200 and a Nutella preview. |
| Responsive layouts | Pass | Public routes, navigation, forms, filters and details were checked at 320x568, 390x844, 568x320, 844x390 and 1280x800. Authenticated comparison, purchase details/history and dashboard also passed overflow and control-size checks across all five sizes. |
| PWA | Pass with stated limits | All five browser profiles report a valid installable manifest. Live service-worker caching supports product list/detail navigation, public HTTP data, dedicated offline recovery and reconnection. Delayed sign-in downloads retain visible loading feedback. The two-version update/activation tests run on an isolated local fixture to avoid changing production during the test. |
| Deployment parity | Pass | All 58 deployed files match the tested build by SHA-256; service-worker cache directives and public JSON response headers were checked over HTTPS. Firebase data remains available independently of the developer's computer. |

Final evidence: **192 regression checks passed** (167 Vitest, 21 PWA/offline,
4 async), plus **75 unique browser checks** across the initial audit and focused
reruns. Of the browser checks, 70 use the deployed HTTPS application and 5 use
the isolated service-worker update fixture. The final combined outcome is 74
passing checks and 1 flaky check that passed its automatic retry. The flaky check
was a delayed Login navigation at 844px. Initial runs also encountered connection
resets and transient authentication network failures; visible recovery paths and
bounded retries were verified. These observations are retained in the reports,
rather than presented as a perfectly stable network run.

The live basket/shopping security scripts and the full two-account browser
workflow passed. The accounts and records created for these checks were removed.
Real credentials were used for these disposable workflows; the separate long
profile layout test deliberately uses a mocked auth response in an isolated
browser context. Provider failure tests deliberately intercept requests; they do
not make the production provider or Firebase unavailable.

Fixes found during verification:

- Malformed public API JSON now shows a useful retry message instead of a raw
  parsing error; the failed response is not cached.
- Login and Signup have their own Suspense loading states, preventing a blank
  main area during a delayed protected-route redirect.
- Corrected purchased-status punctuation and outdated/racy test assertions.

Reproduce with:

```sh
npm test
npm run build
npx playwright test --config playwright.deployed.config.js
node tests/live-baskets.mjs
node tests/live-shopping.mjs
node tests/live-shopping-ui.mjs
node scripts/verify-deployment.mjs
```

The deployed browser configuration allows one retry and retains its result.
Ignored `test-results/deployed-initial-report.json`, `deployed-report.json`,
`final-verification-summary.json`, `deployment-verification.json`, and
`live-public-api.json` hold the run evidence; screenshots and failure traces are
also saved under `test-results`.

Limits: browser emulation was used; physical iOS/Android devices, native OS
installation and a real Google-account popup login were not exercised. Prices
are fictional demo observations. Private records and the dashboard require an
internet connection; the public catalog remains usable offline after caching.


## Task 4 - 2 December 2026

- Application: https://endterm-project-c0b1a.web.app
- Authenticated shopping dashboard: https://endterm-project-c0b1a.web.app/#/dashboard
- Public product catalog: https://endterm-project-c0b1a.web.app/#/products

The dashboard now summarizes actual owner-specific purchase snapshots: six
calculated statistics, product-cost breakdowns by store and category, date/store
filters in the URL, and links to matching products and purchase records. The
current draft count is independent of purchase filters; store selection includes
whole trips. Cost breakdowns exclude travel; the total includes it. Missing
baselines remain unavailable instead of implying zero savings.

Home, About, login, navigation, offline recovery and install metadata describe
BasketWise. Signup requires matching passwords with at least eight characters,
a digit and a non-whitespace special character. Old generic demos retain their
direct URLs but no longer appear in the primary navigation.

Validation: 191 automated checks passed (166 Vitest, 21 PWA/offline, 4 async).
Eight additional real-browser checks passed at 320px and desktop for responsive
routes, navigation, authentication validation and installability. A disposable
Firebase account verified purchase creation, exact dashboard totals, query
persistence, category navigation, independent mobile login, purchase history after
basket removal, and private-state removal on logout. Test accounts and records
were removed. The final HTTPS deployment also passed the full purchase/dashboard
workflow and offline catalog/detail navigation with reconnection. Physical
devices were not tested.

Private shopping records and the dashboard need a connection. The public catalog
retains offline support. Seeded store prices are fictional examples.

## Earlier PWA verification


Verified on 2026-11-19.

- Application: https://endterm-project-c0b1a.web.app
- Public demo catalog: https://endterm-project-c0b1a.web.app/#/catalog
- Offline page: https://endterm-project-c0b1a.web.app/offline
- Public list JSON: https://endterm-project-c0b1a.web.app/api/public/items.json
- Public detail JSON: https://endterm-project-c0b1a.web.app/api/public/items/1.json

| Criterion | Result | Evidence |
| --- | --- | --- |
| Valid, installable PWA | Pass | The deployed manifest parses without errors; Edge reports no installability errors in an isolated regular profile. |
| Service worker lifecycle and updates | Pass | Real-browser tests install two versions, activate the waiting worker through Update now, reload both open tabs, remove the old shell cache, and preserve localStorage and public runtime data. |
| Two caching strategies with management | Pass | Static assets use cache-first; public HTTP JSON uses network-first. Tests cover expiration, entry bounds, concurrent writes, timeouts, and privacy exclusions. |
| Dedicated offline page and indicator | Pass | The precached standalone /offline page includes Retry Connection. Indicators use an uncached, validated network probe; browser tests disable the network and verify recovery. |
| Cached public API data offline | Pass | Real HTTP list/detail JSON from the deployed demo catalog is stored in the worker runtime cache, remains readable offline with a saved-data notice, and refreshes on reconnection. Unvisited details show recovery UI. |
| Responsive, usable mobile UI | Pass | Edge touch emulation verifies 320x568, 390x844, 568x320, and 844x390 layouts, plus desktop. Checks include overflow, control overlap/size, forms, navigation, CRUD, account flows with mocked authentication, rotation, and offline use. |
| Working public deployment | Pass | All 38 live files match the tested production build. Public JSON response types and cache headers were verified over HTTPS. |

The public catalog is fictional, read-only content served through static HTTP JSON
endpoints. It is separate from the editable browser-local collection and never
publishes account information or collection records.

Validation: the existing 142 tests pass, alongside the new real-browser acceptance
checks. Build, targeted lint, and whitespace checks pass. Browser/device checks
use Edge emulation; physical iOS and Android devices were not tested.

To reproduce:

```sh
npm run build
npm test
npm run test:mobile
```

Set `PWA_AUDIT_ORIGIN=https://endterm-project-c0b1a.web.app` when running the installability
and public-HTTP acceptance tests against production. The update test always uses
its own isolated local server and never changes production. If an older version
is open, select **Update now** to load the current deployment.
