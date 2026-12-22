# NuvioGuard 1.0.0
Least-privilege, source-transparent plugin repository for Nuvio (especially Android TV / Fire TV). Built from pinned, licensed upstream source snapshots. For media you own, have licensed access to, or are otherwise authorized to stream.

## Install
1. In a Nuvio build that supports plugins, open Settings → Content & Discovery → Plugins → Add repository.
2. Paste the [public strict manifest URL](https://raw.githubusercontent.com/dkck1/NuvioGuard/refs/heads/main/manifest.json).
3. Start with only **NuvioGuard Core** enabled. Other packs ship disabled. Enable additional packs one by one. Do not install the individual and grouped manifests together because that duplicates requests.

To list providers separately, use the [individual manifest](https://raw.githubusercontent.com/dkck1/NuvioGuard/refs/heads/main/individual/manifest.json). The [experimental manifest](https://raw.githubusercontent.com/dkck1/NuvioGuard/refs/heads/main/experimental/manifest.json) lists quarantined providers for separate testing. Both lists start with every entry disabled.

To host your own copy, keep the project root available on an HTTPS static host. Preserve the source, licenses and corresponding upstream code. Keep private credentials, local imports and personalized PenguPlay URLs out of published copies.

For a local test only, run `python -m http.server 8765 --bind 0.0.0.0` from this folder on your trusted LAN, then point Nuvio at `http://YOUR_PC_LAN_IP:8765/manifest.json` if your build supports local repositories. Restrict the listening port to your own LAN/firewall. The plugin fetch guard itself denies private and literal IP URLs.

## Which manifest?
| File | Purpose |
|---|---|
| manifest.json | Grouped. Default Core (castle, 4khdhub, kurage) uses media-https output so it returns links; the other packs and an opt-in strict Core allow only known hostnames for discovery and playback |
| manifest-coverage.json | Explicit opt-in: same discovery restrictions, allows additional public-looking HTTPS playback CDN URLs |
| manifest-individual.json | One guarded adapter per non-quarantined provider, all off by default. Also contains the opt-in `NuvioGuard Mixed Best` pack (links from several providers sorted best quality first; enable it alone) |
| manifest-experimental.json | Providers that did not complete synthetic network testing or did not emit requests; all disabled |

Strict can reject legitimate dynamically generated CDN URLs. Coverage preserves more compatible playback URLs but cannot ensure DNS resolution and player redirects are public. Do not enable coverage if strict least privilege is essential. No claim that all content survives filtering; zero network permission means zero remote content.

## What the guard actually does
- One explicit per-provider exact hostname policy; no wildcard, IP literals, local names, non-HTTPS, unusual ports or URL credentials.
- Denies arbitrary native modules; allows only parser/crypto modules provided by Nuvio and a tiny local util stub. No user settings, API credentials, actual device profile, filesystem, account, contacts, clipboard or storage API are intentionally granted. Upstream providers receive media identifiers and a synthetic settings object.
- Host-native fetch is captured by the guard; provider lexical globals are restricted and known native bindings shadowed. Redirects use manual mode, each hop is checked, cross-origin POST redirects are blocked. The latest reviewed Android TV runtime supports manual redirects; older versions may not.
- Strips source Authorization/Cookie, device, proxy and unapproved custom headers, and restricts POST capability to source-specific approved hosts. Discovers metadata with no user tokens or personal data. Some sources requiring auth/signature/cookie headers will return nothing. Existing open-source files may contain public project API credentials and endpoints; these are **not** user secrets.
- Request quotas, native-independent checks between requests, 2–3 worker concurrency per pack, 2 requests per host, concurrency reduced on failures/slow responses, host cooldown, metadata single-flight cache, response/body/stream count limits, no full media probes, URL and header sanitization, deduplication, quality preference and discovery latency ranking. Does not drop 4K based on size; prioritizes 1080p by default. Change `src/build-config.json` to "highest", "4k", "1080p" or "720p" and rebuild.
- No persistent analytics, device ID collection or remote code update mechanism in our wrapper. All source snapshots are pinned; review changes, rebuild and bump versions manually. The Nuvio app itself may periodically refresh manifests and log fetch URLs.
- Diagnostics available via module.getDiagnostics() for local tests; counts/hostnames only, no title strings, account credentials or full URL logs. No telemetry upload.

## Critical security boundaries
This is a cooperative JavaScript guard, **not a hardened execution sandbox**. JavaScript closures and a restricted global object cannot guarantee isolation against deliberately malicious code (prototype traversal, native bridge escape, engine vulnerabilities). Actual zero device permissions and IP resolution/redirect enforcement require Nuvio's native runtime/OS to enforce them. The guard cannot validate actual DNS addresses, prevent DNS rebinding, intercept the separate video player, guarantee cancellation of an in-flight native request, or cap the native body before it is delivered. Nuvio TV's currently reviewed source uses a native timeout and creates a fresh QuickJS instance per provider execution; cache/health state is therefore **only in-run**, not across different titles or app restarts. Native runtime currently maps HEAD to GET; guard denies HEAD by default to avoid unexpectedly fetching media. Source-specific compatibility is deliberately sacrificed when necessary. Use an isolated guest Wi-Fi/VLAN and keep Nuvio current.
No remote service is contacted by the build tool. Local provider source is not loaded dynamically at runtime. Media sources receive your connection IP and the queries needed to provide streams, which cannot be prevented without an intermediary.

## Rebuild and test
Requires Python 3.9+ and Node 18+ (Node 24 recommended).
```
python tools/build.py
node --test tests/guard.test.js
node --expose-internals tests/preflight.js
```
Preflight uses Node's internal Acorn parser, or install acorn as a dev-only dependency if needed. The security tests use mock endpoints. No real media playback or Android hardware verification has been performed.
`tests/smoke-one.js` executes generated files in a Node VM with synthetic metadata/empty results. For stronger isolation run in a network-unshared process. The validation run used browser-bundled cheerio-without-node-native and crypto-js as runtime dependencies. See docs/smoke-results.json; a successful smoke test signifies return of a well-shaped array, not successful content retrieval.

## Additional repos
The source catalog contains upstream URL, commit, individual source SHA-256 and explicit host policy. All-in-One's public repository currently has no repository license: no AIO code is republished. Its 66-provider comparison is in docs/all-in-one-source-inventory.json. The optional `tools/import_aio.py` accepts a local checkout and explicit per-provider host policy only if you have the necessary rights; opaque code is rejected and imports remain experimental. Never publish a local import unless you have redistribution rights. The official PenguPlay addon is a separate authenticated server-side service. See docs/PenguPlay.md; no token extraction, authentication bypass or copying its protected service code.

## Credits and licenses
Our guard and build scripts are AGPL-3.0-only. Upstream source files retain their GPL-3.0 or AGPL-3.0 notices and original source authorship. The combined distribution includes both license texts and corresponding source snapshots under upstream/. Sources and modifications are documented in docs/source-catalog.json; do not remove the original notices. No proprietary brand affiliation. 

To recreate the optional browser library fixture for offline smoke tests:
```
npm install --ignore-scripts --no-audit --no-fund
npx --no-install esbuild tests/bundle-libs.js --bundle --platform=browser --format=iife --outfile=/tmp/ng-test-libs.js
unshare -Urn node --permission --allow-fs-read="$PWD" --allow-fs-read=/tmp/ng-test-libs.js tests/smoke-one.js providers/individual-cinevibe.js /tmp/ng-test-libs.js
```
The Linux namespace command is optional for diagnostics but recommended for untrusted code. Node VM isolation alone is insufficient for malicious code.

## IP privacy / Fire TV VPN kill switch
See **docs/IP-PRIVACY.md** for a separate isolated OpenWrt/Fire TV WireGuard-only network guide, DNS/IPv6 leak checks, strict routing and firewall kill-switch verification. The plugin cannot spoof a TCP/IP source or install/configure a device VPN; it deliberately rejects IP-forwarding headers and nonpublic IP literals. No automatic router modifications or random proxy rotation are included.

## Developer and coding-agent handoff

This is a complete source project, not only a plugin distribution. Start with [AGENTS.md](AGENTS.md) when using Codex, Claude Code, OpenCode or another coding assistant.

Send `update list` by itself to request a [full provider refresh](docs/DEVELOPMENT.md#full-provider-refresh-update-list). It checks for official replacements when existing sites move or stop responding, reviews and tests those endpoints under Strict, and rebuilds the grouped, individual, and experimental lists.

| Document | Purpose |
|---|---|
| [Architecture](docs/ARCHITECTURE.md) | Build and runtime flow, policy/state boundaries |
| [Development](docs/DEVELOPMENT.md) | Setup, tests, real-device validation and release procedure |
| [Providers](docs/PROVIDERS.md) | Source onboarding, review and quarantine |
| [Security](SECURITY.md) | Threat model, limitations and reporting |
| [Roadmap](docs/ROADMAP.md) | Outstanding tasks and priorities |
| [Contributing](CONTRIBUTING.md) | Changes and review workflow |
| [Changelog](CHANGELOG.md) | Release history |
| [IP privacy](docs/IP-PRIVACY.md) | VPN isolation and leak prevention |
| [Build report](docs/BUILD-REPORT.md) | Historical test evidence |
| [Sweep, 22 Dec 2026](docs/SWEEP-2026-12-22.md) | Provider sweep and zero-result rerun results |
| [Domain evidence](docs/DOMAIN-EVIDENCE.md) | Approved, trial, held and denied domains and the rules |
| [Decisions](DECISIONS.md) | Policy decisions with reasons |`n| [Device test](docs/DEVICE-TEST.md) | Fire TV checklist: what to enable, in what order, what to report |

Additional offline release check: `python tools/check_release.py`. A read-only GitHub Actions validation workflow is included; importing the archive does not publish it or execute the workflow. Generated provider scripts should be rebuilt rather than edited by hand.
