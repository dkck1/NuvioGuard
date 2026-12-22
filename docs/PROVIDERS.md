# Provider onboarding and maintenance

Use [`update list`](DEVELOPMENT.md#full-provider-refresh-update-list) to refresh the whole catalog. Apply the review below to existing providers as well as new candidates. Base retention and promotion decisions on evidence for the reviewed source revision and policy.

For a failed or blocked site, look for an official move in the maintainer's current source, releases, or announcements. Record the old endpoint, documented replacement, evidence link, and reachability and Strict test outcomes. Treat a redirect as a candidate for review. Keep endpoints subject to the same exact allowlists and access controls, and keep the provider disabled when a replacement cannot be verified.

## Source of truth
| File | Role |
|---|---|
| tools/build.py | Pinned upstream repository metadata and deduplication order |
| upstream/ | Corresponding source snapshots with licenses |
| src/audit-hosts.json | Historical pinned discovery observations |
| src/overrides.json | Explicit host/path/POST/deny capability overrides |
| src/quarantine.json | Restricted providers and reasons |
| docs/source-catalog.json | Generated selected provider specs, source paths, hashes and repository commit IDs |
| docs/all-in-one-source-inventory.json | Comparison and licensed alternative coverage, not copied AIO code |
| docs/excluded.json | Generated exclusions and reasons |

## Add or update a provider
1. Verify source origin, copyright/license, commit and redistribution rights; preserve corresponding source.
2. Inspect readable source first. Reject opaque obfuscation, direct native bridge calls, dynamic execution, unsafe imports, credentials harvesting or intentional access to private endpoints. Static preflight is not exhaustive.
3. Record necessary HTTPS hostnames, paths and methods. Start with the narrowest explicit policy (manualOnly when practical), include only approved POST hosts and required configuration JSON paths. Never allow wildcard domains or automatically trust new redirect/CDN destinations.
4. Run build/preflight/unit/release checks. Test in a network-isolated synthetic harness. Quarantine failures or no-traffic sources until investigated.
5. Verify physical device playback separately with authorized media. Update evidence with date, version and reproducible tests. A successful synthetic test is not a current availability or safety certification.
6. Review source-catalog and manifest diffs for any new capabilities; avoid duplicating providers across simultaneous manifests.

## AIO and other third-party service boundaries
All-in-One is not republished as a whole; only separately licensed implementations are shipped. Use tools/import_aio.py exclusively with a local checkout, explicit per-provider policy and necessary reuse rights. See `python tools/import_aio.py --help`. Imported code must remain local until rights and review are established. Never publish credentials or a private import by accident. PenguPlay is a separate official authenticated addon; docs/PenguPlay.md explains the boundary.
