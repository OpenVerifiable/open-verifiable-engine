# ADR-090: Trust Profiles and Evaluation Over Manifest Rights Assertions

**Status:** Accepted  
**Date:** 2026-03-27  
**Context:** ISO/IEC **21617-2** defines Trust Profiles and the structure of trust evaluation over assets. C2PA manifests may contain multiple assertions, including **rights-related** assertions such as `cawg.training-mining` and (when specified) **`jpt.rights`**. Informal input from JPEG Trust TWG leadership (non-normative) confirms that Trust Profiles can be used to evaluate **anything in the manifest** that profile authors choose to target, subject to the profile’s defined indicators and rules.

## Decision

OVE treats **Trust Profiles** (YAML or equivalent) as able to **evaluate any manifest assertion** that the profile schema and indicators reference, including:

- **`jpt.rights`** (embedded or referenced per **ADR-088**),
- **`cawg.training-mining`** and other CAWG rights assertions,
- Assertions used for integrity, provenance, or other evidence the profile is written to inspect.

This is **consistent with ISO/IEC 21617-2**: the standard defines Trust Profile mechanisms; **which** assertions a given profile examines is a **profile design** choice, not a single fixed checklist in this ADR.

**Separation of concerns:** Evaluating **rights metadata** (present, consistent, allowed/prohibited relative to policy) is **in scope** for Trust Profiles and the profile-evaluator pipeline. **Payment settlement**, **micropayment execution**, and **payment-protocol selection** are **out of scope** for Trust Profile evaluation—they belong in integration, coordination services, and deployment configuration (payment abstraction at the product layer).

## Consequences

- Profile authors may add indicators that depend on rights assertions; the evaluator must pass manifest data needed for those rules.
- Rights evaluation remains **evidence-based** (what the manifest and referenced policy say), not a substitute for legal interpretation or automated licensing payment.
- Coexistence and precedence when multiple rights assertions appear follow **ADR-089**.

## References

- ISO/IEC 21617-2 — Trust Profiles and related Trust Report semantics (profile-defined evaluation).
- Related: **ADR-088**, **ADR-089**.
