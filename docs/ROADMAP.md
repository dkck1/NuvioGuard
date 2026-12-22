# Roadmap and open issues

## Priority 0: validate actual operation
- Physical Nuvio Android/Fire TV compatibility, stream availability, playback, native redirect semantics and performance tests with authorized sources.
- Confirm fail-closed behavior of native DNS and player networking using isolated VPN-only network.
- Review all eligible provider host policies individually; static candidates are not exhaustive manual audits.
- Add independent security review for code execution boundaries; consider native isolation changes upstream.

## Priority 1: harden and maintain
- Reproducible fixture suite with approved immutable samples, test coverage metrics and a reviewed dependency lockfile.
- Improve parser/kernel/native isolation tests, hard deadlines and DNS address validation at the native-host boundary (not implementable reliably in JS alone).
- Improve provider diagnostics without transmitting telemetry, credentials or full URLs.
- Formalize a secure vulnerability contact and release signing/checksums upon actual publication.
- Investigate experimental providers one by one; never enable them solely to increase counts.

## Priority 2: performance and user experience
- Measure latency and source success on actual hardware, tune limits with evidence.
- Optional user-configurable quality preferences and source selection, only if supported by the host interface without supplying secrets to adapters.
- Review language coverage and licensed source options; retain deduplication and clear provenance.

No remote backend, automatic source downloads, public proxy rotation or router control are planned by default. The maintainer should obtain explicit user approval before adding any external service, telemetry or credential handling.
