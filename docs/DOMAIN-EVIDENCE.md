# Domain evidence policy

`data/domain-evidence.json` is the record of every domain we reviewed after providers failed on moved or rotated sites. It is not read at runtime and is not part of any provider file.

## Statuses
- `approved`: may be granted as an exact host to the listed providers (via `src/approved-hosts.json`). The build refuses an approval without an `approved` row here.
- `trial`: allowed only in a local test build outside the release tree.
- `hold`: not approved. Reasons include an access denial (Cloudflare challenge or HTTP 403, never worked around), no DNS, a conflicting domain listed by a community directory, weak or no ownership evidence, or appearing on blocklists whose original entry has not been verified.
- `deny`: confirmed bad. Nothing is `deny` yet; blocklist mentions alone are labelled `hold`.

## Enforcement
- `tools/build.py` removes `hold`, `deny` and `trial` domains (and subdomains, and suffix permissions that would cover them) from every generated permission list.
- `tools/check_release.py` calls `tools/domain_policy.py` and fails if any shipped provider file or `docs/source-catalog.json` grants such a domain.
- Plain strings inside upstream provider code (for example a table of video-host names) are not permissions. The guard rejects requests to hosts it has not approved. `domain_policy.code_mentions()` reports them for information.
- There is deliberately no runtime denylist: it would publish the names, go stale on installed clients, and the guard already works by exact approvals.

## Rules for new entries
- A rotated domain is approved only when a trusted maintainer names it in a pinned commit or `domains.json` and it shares a verified registrable domain with an approved host, or after manual ownership review.
- Name similarity, a redirect from the old site, or a repository mention is never enough.
- An entry expires into review (`reviewBy`), never into approval. A re-registered domain is a new decision.
- Re-review at every provider refresh and at least every 90 days.
