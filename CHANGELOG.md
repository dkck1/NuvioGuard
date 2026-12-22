# Changelog

## Unreleased
- Links are now sorted best quality first across all providers inside one script (`qualityPreference: highest`): real resolution parsing (8K/2160/1440/1080/720/576/480, bare HD=720, HDR is not HD), small tie-break for Dolby Vision/HDR/remux, deterministic ties (provider priority, source order, position), then URL dedupe. Network timing no longer affects order. Tests: 18.
- Added opt-in `NuvioGuard Mixed Best` entry (`providers/mixed-best.js`, in the individual manifest, disabled): 4khdhub, anizen, flixtrz, gokuhd, flixvision, webflix in one script, media-https, so their links are mixed and sorted together. Enable it alone, not together with those providers' individual entries. Nuvio's own cross-plugin ordering is unverified, so mixing is only guaranteed inside one script.
- Movie requests drop streams that carry an episode marker (S01E01) in the URL path or title (wrong-title matches, e.g. castle for an obscure movie).
- Promoted flixtrz, anikoto and french-anime from experimental after live results (TMDB 1286656, Google DNS).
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
