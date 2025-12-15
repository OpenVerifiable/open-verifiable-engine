# Duplicate Detection Development Phases - Index

## Quick Navigation

### Phase Documents
- [Phase 1: Database Schema & Object Storage](./PHASE_1_DATABASE_AND_STORAGE.md) - 2-3 weeks
- [Phase 2: Content Registration DLR Storage](./PHASE_2_CONTENT_REGISTRATION_DLR.md) - 2-3 weeks
- [Phase 3: Duplicate Query Service](./PHASE_3_DUPLICATE_QUERY_SERVICE.md) - 2-3 weeks
- [Phase 4: UI Integration & Match Display](./PHASE_4_UI_INTEGRATION.md) - 2 weeks
- [Phase 5: Metrics & Analytics](./PHASE_5_METRICS_ANALYTICS.md) - 1-2 weeks
- [Phase 6: X.402 Payment Integration](./PHASE_6_X402_PAYMENT_INTEGRATION.md) - 2-3 weeks

### Planning Documents
- [README](./README.md) - Overview and timeline
- [Implementation Plan](./IMPLEMENTATION_PLAN.md) - Complete implementation guide
- [ADRs Summary](./ADRS_SUMMARY.md) - Architecture Decision Records

## Architecture Decision Records

### New ADRs (Proposed)
- [ADR 028: Two-Tier Storage Architecture](../../governance/adrs/028-two-tier-storage-architecture.md)
- [ADR 029: Entity/Custodian Envelope Pattern](../../governance/adrs/029-entity-custodian-envelope-pattern.md)
- [ADR 030: Content Registrar DID Pattern](../../governance/adrs/030-content-registrar-did-pattern.md)
- [ADR 031: Why Object Storage Over Encrypted DB](../../governance/adrs/031-why-object-storage-over-encrypted-db.md)

### Related Existing ADRs
- [ADR 001: Entity-Native Architecture](../../governance/adrs/001-entity-native-architecture.md)
- [ADR 005: Storage Abstraction](../../governance/adrs/005-storage-abstraction.md)
- [ADR 006: Duplicate Detection Strategy](../../governance/adrs/006-duplicate-detection.md)
- [ADR 018: cheqd-studio Integration](../../governance/adrs/018-cheqd-studio-integration.md)
- [ADR 020: Proof Anchoring DLRs](../../governance/adrs/020-proof-anchoring-dlrs.md)

## Key Concepts

### Two-Tier Storage
- **Object Storage**: Full OVE envelopes (encrypted blobs)
- **Postgres Index**: Only queryable metadata
- **No Duplication**: Full data exists only in object storage

### Entity/Custodian Pattern
- **Entity**: Who the data is *about* (content creator/owner)
- **Custodian**: Who currently *holds* the data (storage provider)
- Enables portability and multi-custodian storage

### Content Registrar DID
- Single DID indexing all Content Registration credentials
- DLRs contain references to object storage URIs
- Enables decentralized duplicate detection

## Metrics Tracking

### Content Registration Metrics
- Total registrations
- Publicly accessible count
- By entity / custodian

### Verification Metrics
- Duplicate queries
- Matches found
- Exact vs similar matches

### Payment Metrics (Phase 6)
- Payment-gated queries
- Payment completion rate
- Revenue from duplicate access

## Getting Started

1. **Review ADRs**: Understand the architectural decisions
2. **Set Up Environment**: Configure MinIO + Postgres
3. **Start Phase 1**: Begin database schema and object storage setup
4. **Follow Phases**: Implement phases sequentially

## Status

**Current Status**: 🆕 Planning Phase  
**Next Step**: Review and approve ADRs 028-031  
**Estimated Start**: After ADR approval




