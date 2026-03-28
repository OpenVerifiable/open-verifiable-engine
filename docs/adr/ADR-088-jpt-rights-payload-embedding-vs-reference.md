# ADR-088: `jpt.rights` — Embedded ODRL vs External Reference

**Status:** Accepted  
**Date:** 2026-03-27  
**Context:** JPEG Trust is expected to define a `jpt.rights` assertion for machine-readable rights policy, typically ODRL-shaped. Implementers need a clear stance on whether policy may appear entirely in the manifest, at a URL, or both. Informal input from JPEG Trust TWG leadership (non-normative) indicates that **both** embedded payloads and remote references are in scope, and that remote policy may be **static (hash-verifiable)** or **dynamic (unhashed)** with different integrity properties.

## Decision

OVE **supports both consumption paths** when validating or processing manifests:

1. **Embedded policy** — ODRL or JSON-LD (or equivalent rights payload) carried **inline** in the `jpt.rights` assertion.
2. **Referenced policy** — The assertion carries a **reference** to policy at a remote location; consumers **resolve** that reference when evaluating rights.

For referenced content:

- **Static policy** may be bound with a **content hash** (or similar) so verifiers can confirm the policy bytes match an expected commitment.
- **Dynamic policy** may change over time; integrity guarantees differ and evaluators must not assume byte-stable remote content unless the manifest explicitly commits to it.

Which path a **given deployment emits** in a given product phase is an implementation choice in engine or integration code; this ADR does **not** mandate a single serialization. It locks **semantic support**: tooling and Trust Profiles may assume either shape can appear in the wild.

When both CAWG Training-Mining-style assertions and `jpt.rights` may coexist, see **ADR-089**.

## Consequences

- Evaluators, resolvers, and conformance tooling must account for **fetch and resolution** when references are used, including failure modes (unreachable URL, hash mismatch).
- Tests and fixtures should cover **embedded**, **referenced static**, and **referenced dynamic** cases as the stack matures.
- Payment rails and verification URLs remain **out of band** for this ADR; rights assertions express policy, not settlement mechanics.

## References

- Informal TWG discussion (2026): embedded vs remote `jpt.rights` payload options.
- Related: **ADR-089** (coexistence with `cawg.training-mining`), **ADR-090** (Trust Profile evaluation over manifest assertions).
