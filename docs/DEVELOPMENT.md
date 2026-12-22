# Development and release guide

## Prerequisites
Python 3.9+ and Node.js 24 recommended (the unit tests need a modern Node runtime). Core build and invariant checks require no dependencies or Internet connection. Static preflight uses Acorn if installed, otherwise Node's internal Acorn with `--expose-internals`. Internal APIs may change with Node versions.
Optional browser fixture reproduction requires the specified devDependencies. Their direct versions are pinned in package.json; no dependency lockfile was generated. npm may resolve transitive versions differently, so don't treat that installation as fully reproducible. Core CI deliberately uses no npm install.

## Standard commands
```sh
python tools/build.py
python tools/check_release.py
node --test tests/guard.test.js
node --expose-internals tests/preflight.js
```
On Windows, run `python -X utf8 tools/build.py` if the default Python encoding causes a `UnicodeDecodeError`. On a system where Python is named python3, substitute python3. With python on PATH, npm run build, npm run test, and npm run preflight are also available. The builder overwrites generated providers and public manifests, so review the diff.

## Smoke tests
Use tests/smoke-one.js with a generated provider and optional browser library bundle as documented in README.md. Run in a network-isolated Linux namespace with Node permission limits; the VM alone is not adequate. The synthetic fixture uses test media IDs and returns mock JSON, not playable streams. The timeout is five seconds per VM evaluation of the async wrapper. A timeout or no observed request is quarantined pending review. Historical smoke evidence lives in docs/smoke-results.json and docs/pack-smoke-results.json. Reproduce individually before promoting a source. Never run these directly on a production LAN with unrestricted credentials.

## Full provider refresh (`update list`)

The standing command in [AGENTS.md](../AGENTS.md#standing-command-update-list) asks the agent to execute this workflow from beginning to end.

1. **Discover current sources.** Revisit every pinned upstream, check for maintained revisions, and look for new sources eligible for redistribution and authorized use. Compare candidates with the current catalog, exclusions and quarantine. Record proposed additions, updates and removals with their provenance.
   - **Check endpoint changes.** Include blocked and quarantined providers in the lookup. Compare current pinned hostnames with maintainer-controlled repository files, release notes, and announcements. Record the official reference and distinguish DNS failure, HTTP denial, an upstream move, and a valid response with no title match. Review and retest any officially documented replacement using exact host and path policies. Keep unresolved sources disabled.
2. **Review source and permissions.** Follow [Providers](PROVIDERS.md) and [Security](../SECURITY.md). Review retained and candidate implementations and their exact host, path and method policies. Verify the redistribution license and pin the reviewed revision, preserving notices and corresponding source. Review snapshots as data and keep the builder offline. Reject unlicensed or unsafe implementations and quarantine sources whose safety or behavior is unresolved. Preserve strict discovery and output policy.
3. **Build and validate before smoke testing.** Rebuild from the reviewed candidates, then run release, unit and static preflight checks using the commands above. Resolve failures and record the outcomes before any provider runs. Run the individual and pack smoke tests with synthetic fixtures in a dedicated, network-isolated process without user credentials. Record the source revision, policy, date and result. Quarantine timeouts, unsafe behavior, and sources that emit no requests. If isolation is unavailable, record the affected tests as unverified and keep unverified candidates out of the regular lists.
4. **Regenerate and verify the final lists.** Apply quarantine decisions to the authored policy and rebuild the generated providers, strict and coverage packs, individual list, experimental list, both nested `manifest.json` URLs, source catalog and exclusions. Verify provenance, allowlist changes, manifest membership, unique entries and defaults. Only Core starts enabled in grouped manifests. Individual and experimental entries start disabled. Rerun release, unit and preflight checks on the final outputs and retest any packs whose membership changed.
5. **Validate on device and report results.** Run the real-device checklist below when an authorized test device, network and media are available. Use the same public-domain or otherwise authorized title in the original and Strict adapters. Record HTTP status, pre-filter source count, accepted stream count, and playback status when the runtime exposes them. Confirm that the live source recognizes the title. A successful site probe or catalog response establishes reachability only. Update the dated smoke and preflight results, build report, changelog and provider counts wherever they appear. Summarize additions, updates, removals, quarantines and blocked checks. Leave untested device behavior marked unverified. Follow the release procedure if publication is authorized.

## Real-device validation checklist (not yet completed)
- [ ] Run a separately verifiable Nuvio version on a test device with dedicated isolated network.
- [ ] Confirm installing the strict manifest and correct default enabled core.
- [ ] Query authorized media titles, compare expected source behavior and record anonymized diagnostic counts.
- [ ] Validate native redirect manual behavior, host overruns and cancellation.
- [ ] Confirm playback and DNS routes are VPN-only; test tunnel loss and IPv6.
- [ ] Compare memory usage, discovery latency and request count with equivalent unguarded authorized sources. Check throttling under failed hosts.
- [ ] Document exact device/app versions, reproducible issues, coverage losses and tested hosts. Never publish secrets/URLs with credentials.

## Publish a release
1. Preserve original source notices and keep corresponding source, generated files and licenses together. No local-only AIO content in release.
2. Run all offline checks; inspect source catalog and policy changes, review output, and verify ZIP contents.
3. Update versions deliberately in package.json and tools/build.py manifest emitter; regenerate, update CHANGELOG.md and build report.
4. If desired, create/import a repository you control. On a reviewed branch commit the actual project root and push after authorizing publication; raw manifest URLs work once hosted and accessible.
5. Store an immutable release/tag and checksum; review update changes manually. The CI workflow validates checked-in generated files but does not deploy.
6. Roll back by using a prior reviewed repository commit/tag manifest or disabling an affected pack. Nuvio itself may refresh plugins; validate update behavior with the app version being used.

## Troubleshooting
- No streams: check strict output filtering, provider host policy, required cookies/headers and actual host availability. This is not proof of a malicious provider. Don't widen policy indiscriminately. Coverage manifest relaxes output-host matching only.
- Missing provider: inspect docs/excluded.json and src/quarantine.json. Some implementations are duplicates or cannot be shipped with verified rights.
- Native bridge mismatch: confirm app supports plugins and the expected getStreams/fetch contract. Playback tests are separate.
- IP or DNS leak: stop playback and follow docs/IP-PRIVACY.md. Fix routing/firewall rather than modifying JS headers.

## Domain evidence step (part of every refresh)
For each provider that fails on a moved or blocked domain: record it in `data/domain-evidence.json`, check FMHY (top-priority source, but entries can be stale), the redirect chain from the FMHY-listed domain, and independent provider repositories. Never approve on name similarity or a redirect alone. Test candidate domains only in a local copy of the build outside the repository. Then run `python tools/build.py`, `python tools/check_release.py` and `python tests/test_domain_policy.py`.
