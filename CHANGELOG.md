# Changelog

## Unreleased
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
