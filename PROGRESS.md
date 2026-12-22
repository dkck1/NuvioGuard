# Project handoff

Goal: Maximize working Nuvio providers on Fire TV without weakening privacy/safety (strict stays default for grouped manifests).
Status:
- Done (uncommitted): media-https output policy for individual/experimental scripts, per-provider host/suffix overrides, crypto/axios facades, Origin/Referer fix, GET retry, cross-origin POST->GET redirect fix. 16 unit tests, release PASS (177 sources, 89 regular, 88 experimental), preflight 0 issues.
- Live guarded check (2026-12-22): 29/39 previously blocked pairs accepted. 4khdhub, toonstream, streamflix, anikage, kurage, asyaanimeleri, movix, animeworld work; hdhub got hostSuffixes (workers.dev, r2.cloudflarestorage.com) but is NOT retested.
- Imported 4 GPL repos (67 sources: bebokurd, onrctr, chriskey, mkv9903): 0 playable in live check (embed pages only, or sites unreachable) -> quarantined.
Next step: refresh Core (dead dvdplay/cinemacity/vixsrc), update BUILD-REPORT/README/SECURITY/ARCHITECTURE docs, verify upstream LICENSE files, test mixed-best on Fire TV (alone), then local commit for review.
Known issues: no real device/Nuvio runtime verification (crypto/axios/globals in QuickJS unverified). vidlink/trybox/yapgrid return page URLs (filtered). webflix wrong paths for movies (upstream). Nothing committed or published.
Key files: src/guard.js, src/overrides.json, src/quarantine.json, tools/build.py, tests/guard.test.js, CHANGELOG.md.
How to run/test: python -X utf8 tools/build.py; python tools/check_release.py; node --test tests/guard.test.js (needs NODE_PATH with crypto-js/cheerio); node --expose-internals tests/preflight.js (run WITHOUT NODE_PATH).
