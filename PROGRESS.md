# Project handoff

Goal: maximize working Nuvio providers on Fire TV without weakening privacy/safety (Strict stays default for grouped manifests).

Status (2026-12-22, all uncommitted):
- Done: media-https output for individual/experimental scripts; highest-first quality ranking; opt-in mixed-best pack; domain evidence policy (data/domain-evidence.json, tools/domain_policy.py, build filter, release gate, src/approved-hosts.json); relays denied; 4 GPL upstreams imported (67 sources, quarantined); full sweep + zero-result rerun saved in docs/SWEEP-2026-12-22.md.
- Numbers (docs/sweep-2026-12-22.json): 177 providers = 31 works, 10 partial, 8 links-not-confirmed, 128 zero; rerun of 128: 89 empty, 24 domain-blocked, 7 timeouts, 2 budget, 4 guard-loses, 2 false positives.
- Default Core (manifest.json) uses media-https: 23 links on 5/8 titles vs 0 for strict (synthetic, not device).
- Checks: release PASS (177: 37 regular, 140 experimental), 19 guard + 6 domain-policy tests, preflight 0.
- Decisions: DECISIONS.md (custom headers blocked, relays denied, domain policy, regular = 37 confirmed-live only, Core = castle/4khdhub/kurage, all further work in experimental).

Next steps:
1. Ask owner, then run the Strict/Coverage pack pass on the final build.
2. Held after sweep (confirmed live but not promoted): voiranime-one, voiranime-rip, voiranime (titles unverified), fullanime (QuickJS stack error). 30-title language-appropriate rerun of the 89 empty providers before moving any to experimental.
3. moviesdrive isolated trial (new7.moviesdrive.cyou only); review each hubcloud hop.
4. All work now happens in the experimental set (see AGENTS.md Working set).
5. Fire TV test of mixed-best and gokuhd (needs Google DNS or allowlisting hubcloud/fastdl on the TV).

Known issues: no device verification; Nuvio cross-plugin ordering and QuickJS shims unverified; vidlink/gokuhd/animetr rate-limited on probe; filemoon.sx/bysebuho.com appear only as plain strings in upstream code (not permissions).

Key files: src/guard.js, src/overrides.json, src/approved-hosts.json, src/quarantine.json, data/domain-evidence.json, tools/build.py, tools/domain_policy.py, tools/check_release.py, DECISIONS.md.
How to test: python -X utf8 tools/build.py; python tools/check_release.py; python tests/test_domain_policy.py; node --test tests/guard.test.js (NODE_PATH with crypto-js/cheerio); node --expose-internals tests/preflight.js (without NODE_PATH).
