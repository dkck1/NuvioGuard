# Architecture

## Build-time data flow
```mermaid
flowchart TD
  U[Pinned upstream snapshots and notices] --> B[Offline Python builder]
  P[Host and quarantine policies] --> B
  G[Authored JavaScript guard] --> B
  C[Build preferences] --> B
  B --> M[Four public manifests]
  B --> J[Generated provider JavaScript]
  B --> S[Source catalog and exclusions]
  M --> N[Nuvio plugin registry]
  J --> N
```

- Repository roots, versions and license labels are declared in tools/build.py.
- The builder reads each upstream manifest, normalizes identifiers, chooses the earlier licensed adapter for duplicate IDs, validates source paths, excludes opaque patterns/direct native references, derives hostname candidates and applies override/quarantine data.
- The builder embeds source in a restricted lexical factory and the guard in generated provider scripts. No upstream code executes during build. Host candidates derived from text are not an independent security review.
- The core group is the preferred Yoru adapters. Additional tested adapters form small packs grouped by upstream repository. Quarantined sources enter the experimental manifest only. Individual and experimental entries are disabled by default.
- The build emits provenance and source hashes in docs/source-catalog.json and exclusions in docs/excluded.json.

## Runtime data flow
```mermaid
flowchart TD
  A[Nuvio invokes getStreams] --> P[Guard instance per call]
  P --> W[Bounded source workers]
  W --> F[Provider factory with restricted lexical globals]
  F --> Q[Guarded fetch]
  Q --> V{Host method and budget allowed?}
  V -->|No| X[Reject]
  V -->|Yes| H[Native fetch with manual redirect]
  H --> R[Validate redirect response size and headers]
  R --> F
  F --> O[Sanitize output and deduplicate]
  O --> N[Nuvio player]
```

The guard controls cooperating adapter requests, not all code execution and not player traffic. Native modules are selected via a small allowlist; only synthetic settings are supplied intentionally. The host/player remains responsible for playback. Device-based VPN and firewall setup is separate.

## Public provider interface
Generated modules expose `getStreams(tmdbId, mediaType, season, episode)` and `getDiagnostics()`. No extra external service is needed. Source factory contracts are inherited from selected upstream adapters. Native Nuvio fetch/require must be available as expected by the generated wrapper. Returned results are filtered by guard policy before Nuvio processes them.
Diagnostic state exists per call, then the latest summary remains in the loaded module. It records counts and hostnames, not intended telemetry. The host itself can log more information; don't export raw logs containing private URLs.

## State and defaults
The guard defaults to a 45-second admission budget, 12 requests per source, two concurrent requests per host, three redirects, 256 KiB request body, 2 MiB response size check and 600 output streams per guard. Generated packs set a bounded request budget based on source count and use 2 or 3 source workers. These are admission and post-read checks, not hard native resource limits. State is not persistent across title invocations. On-device concurrency depends on how Nuvio schedules independently enabled packs.

## Extensions
Edit src/guard.js for policy or scheduling, src/build-config.json for the quality preference, and tools/build.py for manifest and packaging behavior. Keep discovery permissions scoped regardless of output mode. Coverage mode changes output hostname policy only; it cannot prevent actual playback DNS/redirect leakage.

## Output modes, ranking and domain policy
- `media-https` (individual, experimental and mixed packs) accepts public HTTPS media-shaped URLs; grouped Strict manifests keep exact output host allowlists. Coverage keeps discovery allowlists but accepts public-looking playback URLs.
- Streams are ranked best quality first (`qualityPreference: highest`, parsed resolution, small Dolby Vision, HDR and remux tie-break, deterministic ties), then deduplicated. Mixed ordering is guaranteed only inside one script (`providers/mixed-best.js`). Nuvio's own cross-plugin ordering is unverified.
- Domain policy: `tools/build.py` loads `data/domain-evidence.json`, adds the exact approvals from `src/approved-hosts.json` (each needs an `approved` evidence row) and removes held, denied and trial domains from every permission list. `tools/domain_policy.py` is shared with `tools/check_release.py`, which fails on any grant of a blocked domain.
