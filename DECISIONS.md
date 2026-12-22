# Decisions

Newest first. Superseded entries stay; mark them, never delete.

## 2026-12-22 The enabled default Core uses media-https output (owner: change rules where it gives more links)
- Decision: `manifest.json` now enables `ng-default-core` (Core with `media-https` output, same guard, same exact discovery hosts). The exact-output-host Core stays in the manifest as the disabled, opt-in `ng-strict-core`. The other Strict packs are unchanged (disabled).
- Evidence: same 8 titles, Google DNS, the 3 Core providers: strict Core 0 links (0 of 8 titles); default Core 23 links (5 of 8 titles); the earlier Coverage Core run gave 27 links (6 of 8). Synthetic runs only, not device playback.
- Why: strict output allowlists drop nearly every CDN link, so the default install returned nothing. Safety checks stay: exact discovery hosts, domain evidence gate, header and credential stripping, request caps, media-shape filter.
- Follow-up: the default Core dropped extension-less R2 links (real MKV, HTTP 206) that the Coverage Core kept; 4khdhub now has r2.cloudflarestorage.com as a playback host suffix (output only, never fetchable). Two back-to-back runs: default Core 30 and 30 links, Coverage Core 25 and 29; the only Coverage-only link left is a pixeldrain.dev/u page (HTTP 404 HTML), correctly dropped.
- Supersedes the earlier AGENTS.md line "do not weaken strict mode merely to increase results" for the default Core only.

## 2026-12-22 Only confirmed-live providers stay regular; all further work happens in experimental
- Decision (owner): the regular manifests keep only the 37 providers with confirmed-live links in the 2026-12-22 sweep. The other 140 are in `src/quarantine.json` (experimental, disabled). From now on new imports, retests, trials and fixes are done in the experimental set. A provider moves back to regular only on the owner's go-ahead with title-verified live evidence.
- Core (the enabled default in the grouped manifests) is now `castle`, `4khdhub` and `kurage`, the yoru providers confirmed live. The dead members `cinemacity`, `vixsrc`, `dvdplay`, `anizone`, `cinevibe` and `streamflix` left the preferred list.
- Why: the sweep showed 41 providers with live links and 128 with none; shipping dead providers in the regular manifests wastes time and hides what works.
- Risk: providers whose probe was only rate-limited or denied (`vidlink`, `gokuhd`, `animetr`, `movieblast`) may work on the device. They stay available in the experimental manifest. Strict output allowlists may return fewer links than `media-https`; the Strict/Coverage pass is still pending.
- Held, confirmed live but not promoted: `voiranime-one`, `voiranime-rip`, `voiranime` (titles unverified), `fullanime` (QuickJS stack error).

## 2026-12-22 Custom source headers stay blocked (1jour1film exception rejected)
- Decision: the guard keeps dropping every header outside `knownHeaderNames`, including `x-player-key` and `Cookie`. No per-provider header exception.
- Why: the guard and AGENTS.md reject source-supplied secrets and arbitrary `x-*` headers. The key is static and public and sits in the upstream snapshot we ship, but a fixed copy in `src/overrides.json` would still add an API token to the repo, and a provider-supplied value would let that provider send other data under the same header. Privacy and safety come first.
- Cost: `1jour1film` (original returns direct HLS for 9 of 15 titles) and `dizibox` (needs a Cookie) stay out of the working set.
- Rejected: narrow exception for one provider/host/path (GPT-6.1-Terra review and the owner's priorities argued against; Claude leaned allow). Revisit only after an owner-approved policy change and security review, or if a keyless endpoint is documented by the provider's maintainer.

## 2026-12-22 Third-party relays are denied
- Decision: `r.jina.ai`, `api.allorigins.win` and `corsproxy.io` are `deny` in `data/domain-evidence.json`. The build removes them from every permission list.
- Why: a relay sees each requested URL and can change the response. `dizibox`, `fluneo` and `toonanime` fell back to them. None of the affected providers was in the working set.

## 2026-12-22 Domain evidence policy
- Decision: hosts with status hold, deny or trial are never granted in any shipped file; `tools/domain_policy.py` filters at build time and `tools/check_release.py` fails on any grant. No runtime denylist. FMHY is the top-priority source, but its entries can be stale, so a mismatch is not proof; redirect chains and independent repo evidence are recorded.
- Rejected: runtime denylist (publishes names, goes stale on installed clients); approving by name similarity or redirect alone.
