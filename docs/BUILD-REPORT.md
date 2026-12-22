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
