# Build validation, 22 December 2026
- 110 unique source implementations, 7 licensed upstream repositories.
- 92 individual implementations emitted network attempts with synthetic fixtures; 18 quarantined (8 timed out at 5 seconds, 10 emitted no network attempts).
- 152 generated JavaScript files parsed successfully; 110 upstream files checked for direct dynamic execution or native bridge calls.
- 12 security unit tests passed.
- 22 pack smoke tests passed (21 strict packs + the coverage core); each returned an array from synthetic fixtures.
- 789 intercepted requests from individual smoke tests that returned results; no live media streams or playback tested.
- 32 of 66 All-in-One provider IDs covered by licensed alternative implementations, not copies of the AIO repo.
- Guarded environment is not identical to Nuvio QuickJS. Implementation is a source-level capability restriction, not a true security sandbox.
- All external source snapshots were verified with their repository licenses and archive commit identifiers, not independently audited end-to-end.
- Phisher's official repository was unavailable; a GPL fork contributed one additional distinct source. Ray's repo is abandoned and its providers are opt-in. Gowaru provides French-focused coverage.
- Every source in strict grouped and individual manifests has a corresponding checked-in source policy. Other providers are disabled and isolated into experimental.

## Publication check
GitHub reported the release repository as public. The [strict manifest](https://raw.githubusercontent.com/dkck1/NuvioGuard/refs/heads/main/manifest.json) and its enabled Core provider downloaded without credentials. Physical Fire TV installation and playback remain unverified.

## CineVibe follow-up

Google Public DNS and Cloudflare DNS both returned `SERVFAIL` with zero answers for A and AAAA queries for CineVibe's approved discovery host. A direct HTTPS connection from the test PC failed before an HTTP response. Yoru's public `main` and `multi-file-providers` branches still use the same hostname. CineVibe is quarantined pending verified upstream recovery. These checks did not measure live stream availability for other providers.

## StreamFlix follow-up

The public StreamFlix catalog returned HTTP 200 with 4,119,181 bytes. The server ignored a bounded byte-range request and returned HTTP 200 for the full catalog. Neither of the two standard movie bases in the public configuration used an approved StreamFlix hostname. A network-isolated comparison with a synthetic catalog of the measured size produced one fixture stream in the original adapter and zero in Strict, which recorded `response body limit` before fetching the configuration. Both adapters returned one fixture stream with a small catalog and an approved playback URL. The live comparison made no playback requests. StreamFlix is quarantined pending a bounded catalog lookup and verified playback policy.

## Full refresh checks, 22 December 2026

- The seven pinned source revisions matched the checked branches. Yoru's default branch is a template, so the comparison used its `main` provider branch. The Ray repository is archived.
- Two candidate repositories had GPL-3.0 license metadata and accessible manifests. Each listed four IDs absent from the current catalog. Source review, endpoint review, and authorized playback evidence are pending, so none was added. The original Phisher repository could not be retrieved through the GitHub API.
- No maintainer-documented replacement was verified for CineVibe or StreamFlix. Their quarantines remain in effect.
- [Isolated test results](refresh-results-2026-12-22.json) use a synthetic metadata fixture for the original 1925 version of *The Gold Rush*. All 90 regular individual adapters and all 42 grouped scripts made synthetic requests. Among experimental adapters, two made synthetic requests, ten made none, and eight timed out. The mock sources supplied no playable media. These counts are evidence of code execution only. Live discovery, stream counts and Fire TV playback are unverified.
- The release, unit and preflight checks passed. Strict still has 21 separate packs and Core runs two workers. No lists were published during the refresh.

## QuickJS comparison for the existing adapters

An isolated QuickJS replay of the 90 regular adapters produced synthetic requests for 85 on the first pass. Four of the five inconclusive runs passed on individual retry. Gowaru's FullAnime stopped during adapter loading with a stack error. The same error reproduced in the pinned original and guarded scripts at both tested stack settings, before discovery. FullAnime is disabled in the experimental list pending a QuickJS-compatible upstream version. The dated refresh report remains evidence for the earlier build. On-device behavior and live streams remain unverified.

## Addendum, 22 December 2026: full sweep, rerun and domain policy
See [SWEEP-2026-12-22.md](SWEEP-2026-12-22.md) for method, results and limits. Summary: 177 providers; 41 with confirmed-live links (31 works, 10 partial), 8 with unconfirmed links, 128 zero. The rerun of the 128 on 15 titles, guarded versus original code, found 4 where the guard loses links, 2 false positives and 122 empty in both. Release check PASS (177 sources, 37 regular, 140 experimental, 202 public files), 19 guard tests and 6 domain-policy tests pass, preflight reports 0 failures. No device verification.
