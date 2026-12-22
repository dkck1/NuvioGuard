# Project handoff

Goal: Test and repair the existing NuvioGuard adapters. Do not build separate prototypes (user correction).
Status:
- Open Movies prototype was removed on purpose; its earlier LOG.md entry is historical.
- QuickJS replay of 90 regular adapters (docs/BUILD-REPORT.md): 85 made synthetic requests on first pass, 4 of the other 5 passed on retry, FullAnime failed to load and is now experimental/disabled.
- Release check passes (2026-12-22): 110 sources, 89 regular, 21 experimental.
- Changes are uncommitted and unpublished.
Next step: User to decide what to do next.
Known issues: Live streams and Fire TV playback unverified. CineVibe, StreamFlix and FullAnime quarantines are local only, so the public repo still lacks them. Several source names suggest unlicensed sites (unverified).
Key files: src/quarantine.json, src/guard.js, tools/build.py, docs/BUILD-REPORT.md.
How to run/test: python -X utf8 tools/build.py; python tools/check_release.py; node --test tests/guard.test.js; node --expose-internals tests/preflight.js.
