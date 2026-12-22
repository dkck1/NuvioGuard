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
