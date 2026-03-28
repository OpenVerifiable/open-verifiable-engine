# ADR-089: Coexistence of `cawg.training-mining` and `jpt.rights`

**Status:** Accepted  
**Date:** 2026-03-27  
**Context:** Early pipelines may embed rights using the CAWG **Training-Mining** assertion (`cawg.training-mining`). Later phases may add **`jpt.rights`** with fuller ODRL (or JSON-LD) policy. Informal input from JPEG Trust TWG leadership (non-normative) notes that **no definitive standard answer** yet exists for how validators should treat **both** assertions when present—whether behavior is additive, or one takes precedence on conflict. This is a **standards gap** appropriately escalated to **CAWG** and **JPEG Trust** as specifications evolve.

## Decision

**Standards position:** OVE does **not** assume a global, normative precedence or merge algorithm until CAWG and/or JPEG Trust publish one. Implementations must not hard-code a “standard” ordering that does not exist in a ratified spec.

**Interim OVE rules** (until superseded by standards or a later ADR):

1. **Prefer a single primary rights surface per release** when practical, to avoid ambiguous dual assertions in publisher workflows.
2. When **both** `cawg.training-mining` and `jpt.rights` are present on an asset:
   - **`jpt.rights` takes precedence** for overlapping policy dimensions (e.g. republication terms, AI use) where both express a position, reflecting the richer ODRL-oriented assertion as the authoritative rights statement for those dimensions.
   - **`cawg.training-mining` remains applicable** for dimensions **only** it expresses (e.g. CAWG-specific entry keys) unless `jpt.rights` explicitly subsumes them.
   - If merge logic still yields **contradiction** without a clear winner, evaluation **must surface an ambiguity** (e.g. Trust Report statement or flag) rather than silently picking a branch.

3. **Revisit** this ADR when published guidance defines official merge or precedence rules; OVE rules should **align** with standards when available.

Migration narratives that move republication (or other fields) from CAWG-only keys into `jpt.rights` are **data-model stable** at the publisher-configuration layer; only manifest construction changes.

## Consequences

- Spikes, validators, and Trust Profile authors **must reference this ADR** when testing dual-assertion manifests.
- Trust Profiles may include explicit checks for **conflicting** rights signals across assertions.
- **ADR-088** applies to how `jpt.rights` payloads are embedded or referenced.

## References

- Informal TWG discussion (2026): precedence when both assertions present—defer to CAWG / JPEG Trust for normative rules.
- Related: **ADR-088** (`jpt.rights` payload shapes), **ADR-090** (Trust Profiles and manifest evaluation).
