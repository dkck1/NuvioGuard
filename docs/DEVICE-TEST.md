# Fire TV / Nuvio device test checklist

Purpose: find out what actually plays. Offline and laptop tests (docs/SWEEP-2026-12-22.md) show that links exist and open, not that they play. Nothing here has been run yet. Use authorized content only.

## Before you start
- Record: Nuvio app version, Fire TV model, build commit or manifest date, network name, DNS in use. Do not change DNS only for this test; if hosts such as hubcloud or fastdl do not resolve, note it and decide separately (Google DNS changes who sees your queries).
- Do not enable duplicate packs together. Do not try to get around 403, 451 or challenge pages.
- Use the same two titles every time: one movie and one series episode you have the right to watch.

## Order
1. **Default Core alone** (`manifest.json`, entry `ng-default-core`: castle, 4khdhub, kurage). Leave everything else off.
2. **Mixed Best alone** (`manifest-individual.json`, entry `ng-mixed-best`). Turn Core off first.
3. **One experimental provider at a time** (`experimental/manifest.json`), only if 1 and 2 are done. Suggested first: `gokuhd`, `vidlink` (rate-limited on laptop probes, may work on the device), then `cartoony` and `carateen`.

## Per test, write down
- Search or list time until links appear.
- Number of links, best and worst quality shown, order shown (Nuvio's cross-plugin order is unverified).
- Did the link you picked start playing? Time to first frame.
- Right title? Right language, subtitles?
- Buffering, stalls, crashes, error text. Does it repeat on a second try?

## Report back
A short table: step, title, links shown, link picked, plays yes or no, error text. Any host that failed to resolve. Anything that felt slow or froze the menu on this low-memory device.

## What this does not cover
Long playback, link expiry (signed R2 and worker links expire), DNS-filter interaction, and providers not listed above.
