# Duplicate Detection Development Phases

## Overview
Implementation plan for duplicate detection feature using Cheqd's Content Registrar, following OVE's minimal database approach and integrating with X.402 payment flow.

## Key Principles
1. **Minimal Database**: Only index metadata in Postgres, full credentials in object storage
2. **Entity/Custodian Pattern**: All data follows OVE's entity/custodian envelope pattern
3. **Source of Truth**: Object storage holds full envelopes, Postgres is index only
4. **Payment Integration**: X.402 payment flow for premium duplicate access

## Phase Timeline

| Phase | Duration | Status | Dependencies |
|-------|----------|--------|--------------|
| [Phase 1: Database Schema & Object Storage](./PHASE_1_DATABASE_AND_STORAGE.md) | 2-3 weeks | 🆕 Not Started | None |
| [Phase 2: Content Registration DLR Storage](./PHASE_2_CONTENT_REGISTRATION_DLR.md) | 2-3 weeks | 🆕 Not Started | Phase 1 |
| [Phase 3: Duplicate Query Service](./PHASE_3_DUPLICATE_QUERY_SERVICE.md) | 2-3 weeks | 🆕 Not Started | Phase 2 |
| [Phase 4: UI Integration & Match Display](./PHASE_4_UI_INTEGRATION.md) | 2 weeks | 🆕 Not Started | Phase 3 |
| [Phase 5: Metrics & Analytics](./PHASE_5_METRICS_ANALYTICS.md) | 1-2 weeks | 🆕 Not Started | Phase 4 |
| [Phase 6: X.402 Payment Integration](./PHASE_6_X402_PAYMENT_INTEGRATION.md) | 2-3 weeks | 🆕 Not Started | Phase 5, EPIC 3 |

**Total Estimated Duration**: 11-16 weeks

## Metrics Tracking

### Content Registration Metrics
- **Total Registrations**: Count of Content Registration credentials stored
- **Publicly Accessible**: Count where `is_publicly_accessible = true`
- **By Entity**: Registrations per entity_id
- **By Custodian**: Registrations per custodian_id

### Verification & Duplicate Detection Metrics
- **Duplicate Queries**: Number of duplicate search requests
- **Matches Found**: Average matches per query
- **Exact Matches**: Count of exact hash matches
- **Similar Matches**: Count of perceptual hash matches

### X.402 Payment Metrics (Phase 6)
- **Payment-Gated Queries**: Number of duplicate queries requiring payment
- **Payment Completion Rate**: Completed payments / payment offers
- **Revenue from Duplicate Access**: Total revenue from duplicate match payments

## Related ADRs

### To Be Created
- **ADR 028**: Two-Tier Storage Architecture (Object Storage + Postgres Index)
- **ADR 029**: Entity/Custodian Envelope Pattern
- **ADR 030**: Content Registrar DID Pattern
- **ADR 031**: X.402 Payment Integration for Duplicate Detection

### Existing ADRs
- **ADR 006**: Duplicate Detection Strategy
- **ADR 018**: cheqd-studio Integration
- **ADR 020**: Proof Anchoring DLRs
- **ADR 005**: Storage Abstraction

## Architecture Decisions

### Two-Tier Storage
- **Object Storage (MinIO/S3)**: Full OVE envelopes with encrypted payloads
- **Postgres Index**: Only queryable metadata for fast filtering
- **No Duplication**: Full data exists only in object storage

### Content Registrar DID
- Single DID that indexes all Content Registration credentials
- DLRs contain references to object storage URIs
- Enables decentralized duplicate detection

### Payment Integration
- Free tier: Match count and basic info
- Paid tier: Full match details and verification dossiers
- X.402 offers for payment-gated access

## Success Criteria

### Phase 1
- ✅ Object storage configured and accessible
- ✅ Postgres schema with proper indexes
- ✅ Services follow entity/custodian pattern

### Phase 2
- ✅ Content Registration credentials stored as envelopes
- ✅ DLRs created on Cheqd
- ✅ Index entries in Postgres

### Phase 3
- ✅ Duplicate queries functional
- ✅ Returns full credential data
- ✅ API endpoint tested

### Phase 4
- ✅ UI displays matches
- ✅ Matches Adobe's Content Credentials style
- ✅ Accessible and responsive

### Phase 5
- ✅ Metrics collection functional
- ✅ Key metrics queryable
- ✅ No additional database tables

### Phase 6
- ✅ Payment flow integrated
- ✅ Payment unlocks match details
- ✅ Payment metrics tracked

## Next Steps

1. Review and approve Phase 1 architecture
2. Create ADRs for key decisions
3. Begin Phase 1 implementation
4. Set up development environment (MinIO + Postgres)




