# ADRs for Duplicate Detection & Content Registrar

## Overview
This document summarizes the Architecture Decision Records (ADRs) created to support the duplicate detection feature and Content Registrar implementation.

## ADRs Created

### ADR 028: Two-Tier Storage Architecture
**Status**: Proposed  
**Date**: 2025-01-15

**Decision**: Implement object storage (MinIO/S3) + Postgres index for storing OVE envelopes.

**Key Points**:
- Object storage holds full encrypted envelopes
- Postgres index holds only queryable metadata
- No duplication: full data exists only in object storage
- Enables portability, security, and scalability

**Related**: ADR 029, ADR 031, ADR 005

---

### ADR 029: Entity/Custodian Envelope Pattern
**Status**: Proposed  
**Date**: 2025-01-15

**Decision**: Adopt entity/custodian envelope pattern where every OVE object separates:
- `entity_id`: Who the data is *about*
- `custodian_id`: Who currently *holds* the data

**Key Points**:
- Clear separation of ownership and storage
- Enables portability between custodians
- Works across all content types (credentials, manifests, media)
- Supports encryption and signing

**Related**: ADR 001, ADR 028

---

### ADR 030: Content Registrar DID Pattern
**Status**: Proposed  
**Date**: 2025-01-15

**Decision**: Use single Content Registrar DID (`did:cheqd:testnet:content-registrar`) to index all Content Registration credentials as DLRs.

**Key Points**:
- Single DID for ecosystem-wide discovery
- DLRs contain references to object storage URIs
- Postgres index enables fast local queries
- DLRs provide verifiable proof of registration

**Related**: ADR 018, ADR 020, ADR 028

---

### ADR 031: Why Object Storage Over Encrypted DB
**Status**: Proposed  
**Date**: 2025-01-15

**Decision**: Choose object storage + index over encrypted document DB for better security, portability, and simplicity.

**Key Points**:
- Smaller attack surface when custodian compromised
- Natural fit for end-to-end encryption
- Better portability between custodians
- Simpler security model

**Related**: ADR 028, ADR 029

## ADR Relationships

```
ADR 028 (Two-Tier Storage)
  ├── ADR 029 (Entity/Custodian Envelope) - defines envelope structure
  ├── ADR 031 (Why Object Storage) - security rationale
  └── ADR 005 (Storage Abstraction) - implements abstraction

ADR 030 (Content Registrar DID)
  ├── ADR 018 (cheqd-studio Integration) - uses cheqd-studio
  ├── ADR 020 (Proof Anchoring DLRs) - similar DLR pattern
  └── ADR 028 (Two-Tier Storage) - DLRs reference object storage
```

## Integration with Existing ADRs

### Related Existing ADRs
- **ADR 001**: Entity-Native Architecture - aligns with entity model
- **ADR 005**: Storage Abstraction - implements storage backend abstraction
- **ADR 006**: Duplicate Detection Strategy - detection algorithm (already exists)
- **ADR 018**: cheqd-studio Integration - DLR operations
- **ADR 020**: Proof Anchoring DLRs - similar DLR pattern

### Phase Integration
- **Phase 1**: Implements ADR 028, ADR 029
- **Phase 2**: Implements ADR 030
- **Phase 3-6**: Uses all ADRs for duplicate detection

## Next Steps

1. **Review ADRs**: Technical review of proposed ADRs
2. **Update Existing ADR 006**: Enhance with Content Registrar integration
3. **Create ADR 031**: X.402 Payment Integration (if separate from EPIC 3)
4. **Begin Implementation**: Start Phase 1 after ADR approval

## Approval Status

| ADR | Status | Reviewers Needed |
|-----|--------|------------------|
| ADR 028 | Proposed | Technical Lead, Security Reviewer |
| ADR 029 | Proposed | Technical Lead, Architecture Reviewer |
| ADR 030 | Proposed | Technical Lead, cheqd Integration Lead |
| ADR 031 | Proposed | Security Reviewer, Architecture Reviewer |

## References

- [ADR Template](../governance/adrs/.adr-template.md)
- [ADR Approval Process](../../open-verifiable-architecture-decision-records/docs/governance/adr-approval-process.md)
- Phase Documents: [README.md](./README.md)




