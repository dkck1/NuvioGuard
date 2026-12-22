# NuvioGuard: agent and maintainer instructions

## Mission
Maintain a security-first, locally executing Nuvio plugin collection with wide authorized-source coverage, conservative network capabilities, and predictable performance. The user prioritizes privacy and security over silent compatibility workarounds. Do not weaken the guard silently to increase results; the owner decided (DECISIONS.md, 2026-12-22) that the enabled default Core uses media-https output because strict output allowlists returned no links. Strict packs stay strict and opt-in.

## Start here
1. Read README.md, SECURITY.md, docs/ARCHITECTURE.md, docs/DEVELOPMENT.md and docs/ROADMAP.md.
2. Inspect docs/BUILD-REPORT.md and the dated JSON test results. They are historical observations, not proof of current availability.
3. Check src/guard.js and tools/build.py before making implementation claims.
4. Run the offline baseline (from repository root):
   - `python tools/check_release.py`
   - `node --test tests/guard.test.js`
   - `node --expose-internals tests/preflight.js`
   - `python tools/build.py`, then rerun checks.
5. Check the intended diff. Do not publish, modify a router, or install anything on a user device without authorization.

## Standing command: `update list`
Treat a message consisting of `update list` (case-insensitive, with optional surrounding whitespace) as a request to execute the full provider refresh in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md#full-provider-refresh-update-list). A clear request to update the provider list also invokes it. Run the workflow through discovery, safety review, testing, quarantine decisions, regeneration, and final verification.

Review every existing provider and eligible new candidate using [docs/PROVIDERS.md](docs/PROVIDERS.md). Preserve strict-mode permissions and manifest defaults, keep quarantined entries experimental and disabled, and rebuild all public manifest variants. Report the latest evidence separately for offline checks, isolated synthetic tests, and authorized device playback. Publication requires separate authorization.

Recheck official discovery and playback endpoints during each refresh. For a blocked, retired, or moved endpoint, check the maintainer's current repository, release notes, and official announcements for a documented replacement. Verify its ownership and scope, then test it under the same Strict policy before promoting the provider. Keep unresolved providers disabled. Keep access denials intact and exclude unverified mirrors or proxies.

## Repository conventions
- src/guard.js is hand-maintained runtime policy; tools/build.py generates providers/*.js and public manifests. Never manually patch generated JS.
- src/build-config.json holds quality preference. src/overrides.json, audit-hosts.json and quarantine.json hold source-specific policy. Keep host capabilities as narrow as practicable.
- upstream/ contains pinned licensed upstream snapshots. Preserve author notices, license files, and commit provenance. Do not auto-fetch or execute upstream installers.
- docs/source-catalog.json and docs/excluded.json are generated. Smoke results and build reports are evidence, not guarantees.
- Do not add unlicensed code, user credentials, API tokens, private proxy configurations, or telemetry. Keep authorized local AIO imports ignored by Git and out of public releases.
- Keep strict, coverage, individual, and experimental manifests visibly distinct. Only the intended core is enabled by default in grouped manifests.
- Never claim true sandboxing, anonymous IP addresses, completed Android testing or working streams unless independently verified. The native app/player and DNS/VPN layers are outside this wrapper.

## Working set
The regular manifests hold only providers with confirmed-live evidence (docs/SWEEP-2026-12-22.md). All new imports, retests, trials and fixes happen in the experimental set (src/quarantine.json). Promote to regular only with the owner's go-ahead and title-verified live evidence. See DECISIONS.md.

## Safe development
Run source code only in a dedicated, network-isolated test process with no user credentials. Node VM is not an OS security boundary. Never run unreviewed providers against personal accounts or unrestricted LANs. Use controlled fixtures or authorized media. If static or dynamic checks fail, quarantine the provider and document why. Do not grant direct native bridge access, eval, arbitrary imports, arbitrary hosts, P2P, or forwarded identity headers.

## Acceptance for a change
Add a regression test, rebuild, pass unit/preflight/release checks, inspect static permission and provenance changes, and update the changelog and relevant docs. An actual playback claim additionally requires real Nuvio-device testing with authorized content. Separate known failures from untested behavior. For a new source, follow docs/PROVIDERS.md.
