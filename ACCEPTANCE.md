# Endterm Project acceptance verification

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
