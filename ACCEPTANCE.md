# BasketWise acceptance verification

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
