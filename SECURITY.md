# Security policy and threat model

## Scope
NuvioGuard is a source-level capability-restriction wrapper for compatible Nuvio JavaScript providers. It is not a sandbox, VPN, DNS resolver, malware classifier, DRM solution or guarantee of anonymity. The test environment is Node with mock network responses, not the exact Fire TV runtime.

| Threat | Current mitigation | Residual risk |
|---|---|---|
| Identity headers and cookies | Header allowlist, fixed user-agent, no user credentials passed intentionally | Native host or player may add data; source queries themselves disclose interests |
| LAN access / SSRF | HTTPS DNS hostname syntax, exact source host candidates, private IP literal / common IP-alias blocking, manual redirect validation | DNS rebinding and private resolved IPs are not verified; native redirect implementation matters |
| Malicious source code | Pinned snapshots, static checks, restricted lexical globals, selected host modules | Deliberate JS escape, prototype access and native/engine vulnerabilities may bypass cooperative restrictions |
| Resource exhaustion | Per-run budgets, bounded source concurrency, body/response limits, cooldowns | Native calls may have already allocated data or remain in flight; no hard CPU/memory cap |
| Supply-chain compromise | No automatic fetch in build, source hashes, license and commit metadata, generated release checks | Upstream authors, build tools and original host app remain trust dependencies |
| Privacy leakage during playback | Output URL/header sanitization | Player's DNS, redirects, TLS and media requests are outside guard |
| IP disclosure | No forged IP headers; documented VPN-only isolated network | Destination sees actual egress IP; VPN provider sees traffic metadata |

No claim of complete protection against malicious code. Exact host candidates are derived from pinned source text, historical observations and explicit overrides; their presence in policy does not imply a comprehensive reputation audit. Any first use should remain isolated.

## Report a vulnerability
Do not publish working exploit details, account identifiers, tokens or sensitive URLs. Until a project maintainer establishes a private reporting channel, retain a redacted report locally and contact the repository owner privately. Include affected version, file/provider ID, environment, minimal synthetic reproduction, expected and actual behavior, and suggested correction. Avoid contacting unknown domains, real users or private networks during reproduction.

## Triage and response
1. Disable/quarantine the affected provider or pack, preserve minimal redacted evidence.
2. Identify whether the issue is in the guard, native runtime, source adapter or separate player.
3. Add a regression test; fix least-privilege violations without widening unrelated capabilities.
4. Rebuild, review changes, run offline checks and targeted isolated smoke tests.
5. Publish only reviewed, reproducible artifacts. Communicate remaining risk explicitly.

## Operational hardening
See docs/IP-PRIVACY.md for isolated Wi-Fi, WireGuard-only forwarding, IPv6/DNS leak prevention and kill-switch verification. Never use unknown public proxy lists or spoofed forwarded IP headers. No network changes have been applied to the user's router.

## Output modes, headers and domains (22 December 2026)
- Grouped Strict manifests allow only exact approved hosts for discovery and output. Individual and experimental scripts use `media-https` output (any public HTTPS URL shaped like media, or a per-provider playback host). Playback hosts never become fetchable.
- The guard drops every header outside a small known list, including `Cookie`, `Authorization`, `x-*` keys and device or forwarding headers, even when a provider sets them. A per-provider exception was considered and rejected ([DECISIONS.md](DECISIONS.md)).
- Third-party relays (`r.jina.ai`, `api.allorigins.win`, `corsproxy.io`) are denied.
- `data/domain-evidence.json` records every reviewed domain. Hosts that are held, denied or on trial are removed from all permissions at build time, and `tools/check_release.py` fails if one appears as a permission in a shipped file. Plain strings inside upstream provider code are not permissions. See [docs/DOMAIN-EVIDENCE.md](docs/DOMAIN-EVIDENCE.md).
- Cloudflare challenges, HTTP 403 and HTTP 451 are access denials and are never worked around.
- The enabled default Core in `manifest.json` uses `media-https` output (owner decision, DECISIONS.md). An exact-output-host Core (`ng-strict-core`) is available, disabled.
