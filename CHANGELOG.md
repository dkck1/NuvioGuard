# Changelog

## Unreleased
- Playback-focused policy: individual/experimental scripts use `media-https` output (any public HTTPS URL with a media shape, or a per-provider `playbackHosts`/`playbackHostSuffixes` entry); grouped Strict manifests keep exact output host allowlists. Playback hosts never become fetchable. Added per-provider `hostSuffixes` (GET only), guard-owned `crypto`/`axios` facades, safe globals, bounded POST bodies, Origin/Referer fix, one-shot GET retry, and many reviewed per-provider hosts in `src/overrides.json`. Tests: 16.
- Guarded live check on 39 previously blocked pairs: 29 accepted (was 2 of 139 working pairs). Live results only; no Fire TV playback verified.
- Imported four GPL-3.0 upstreams (bebokurd, onrcvndev/nuvio-plugin-tr, Chriskey23, mkv9903): 67 new sources. Live check (TMDB 550/1399, 109 pairs): 0 accepted streams, so all 67 are in `src/quarantine.json` (disabled experimental). Regular list stays 89.
- Preflight note: do not set `NODE_PATH` to the scratch deps folder when running preflight; its old acorn 2.7.0 causes bogus parser errors.
- Fixed stream URLs with raw spaces (for example vidlink's `ailok.pe` paths) being rejected by the URL syntax check. Spaces are now encoded as `%20`; host policy, control-character and backslash rejection are unchanged. Regression test added. Coverage mode now passes such URLs; Strict still requires an approved host.
- Moved CineVibe to the disabled experimental list after two public resolvers returned `SERVFAIL` for its discovery host. Yoru’s current CineVibe still uses that host.
- Moved StreamFlix to the disabled experimental list because its public catalog exceeds the strict response limit. Kept Core at two workers after the membership change.
- Added official endpoint replacement checks to the `update list` workflow and recorded a dated isolated test run of all generated entries. Live provider validation remains pending.
- Moved Gowaru's FullAnime to the disabled experimental list after its original and guarded scripts both failed to load in the isolated QuickJS harness.

## 1.0.0 (2026-12-22)
- Initial least-privilege guard, local scheduling and generated strict/coverage/individual/experimental manifests.
- 110 distinct licensed source implementations from seven pinned repositories; 92 regular and 18 experimental.
- Static source catalog, test evidence, provider policies, licenses and local-only authorized AIO importer.
- IP privacy guide for isolated VPN-only Wi-Fi; no automatic router/device changes.
- Developer handoff, architecture and security model, contribution and release guide, automated offline validation and CI definition.
- Published the strict manifest on GitHub and verified that it and its Core provider download without signing in. Physical Nuvio/Fire TV playback remains unverified.
- Added NuvioTV-compatible manifest URLs for the individual and experimental provider lists.
