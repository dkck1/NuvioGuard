# Contributing

1. Create a branch from your own repository after importing this archive.
2. Read AGENTS.md and docs/DEVELOPMENT.md. Keep changes narrowly scoped.
3. For source additions or updates, follow docs/PROVIDERS.md, preserve upstream notices and record exact commit and hash. No live sources or credentials in tests.
4. Edit authored files, not generated provider scripts.
5. Run builds and tests from the root, and verify manifests. Check `git diff` for unintended capability expansion.
6. Update documentation and CHANGELOG.md. Explain test gaps rather than inflating coverage or security claims.
7. Review the pull request checklist: licensing verified; hosts/methods minimal; strict mode still default; experimental sources default off; no tokens; corresponding source included; deterministic regeneration; offline tests pass.

Report security issues privately using SECURITY.md. The included CI workflow runs offline build and unit/preflight/release checks; it intentionally does not run untrusted provider scripts or claim live playback.
