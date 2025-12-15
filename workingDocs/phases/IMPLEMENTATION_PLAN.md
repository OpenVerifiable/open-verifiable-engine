# Duplicate Detection Implementation Plan

## Executive Summary

This document outlines the complete implementation plan for duplicate detection using Cheqd's Content Registrar, following OVE's minimal database approach and integrating with X.402 payment flow.

**Total Duration**: 11-16 weeks  
**Epic**: Duplicate Detection & Content Registrar  
**Dependencies**: EPIC 3 (X.402 + USDC) for Phase 6

## Architecture Overview

### Two-Tier Storage Pattern
- **Object Storage (MinIO/S3)**: Full OVE envelopes with encrypted payloads
- **Postgres Index**: Only queryable metadata for fast filtering
- **Content Registrar DID**: Single DID indexing all Content Registration credentials

### Entity/Custodian Pattern
- **Entity**: Who the data is *about* (content creator/owner)
- **Custodian**: Who currently *holds* the data (storage provider)
- Enables portability and multi-custodian storage

## Development Phases

### Phase 1: Database Schema & Object Storage Infrastructure (2-3 weeks)
**Goal**: Establish foundational storage infrastructure

**Key Deliverables**:
- MinIO/S3 object storage configured
- Postgres schema with `ove_objects_index` and `content_registration_index`
- Object storage service interface
- Index service interface

**ADRs**:
- ADR 028: Two-Tier Storage Architecture
- ADR 029: Entity/Custodian Envelope Pattern

**See**: [PHASE_1_DATABASE_AND_STORAGE.md](./PHASE_1_DATABASE_AND_STORAGE.md)

---

### Phase 2: Content Registration DLR Storage (2-3 weeks)
**Goal**: Store Content Registration credentials using two-tier storage

**Key Deliverables**:
- Content Registrar DID created
- OVE envelope creation from credentials
- DLR creation on Cheqd
- Index synchronization

**ADRs**:
- ADR 030: Content Registrar DID Pattern

**See**: [PHASE_2_CONTENT_REGISTRATION_DLR.md](./PHASE_2_CONTENT_REGISTRATION_DLR.md)

---

### Phase 3: Duplicate Query Service (2-3 weeks)
**Goal**: Build query service for duplicate detection

**Key Deliverables**:
- Hash-based query service
- Perceptual hash query service
- Hamming distance calculation
- DID resolution and service endpoints
- API endpoint `/api/v1/duplicates/search`

**See**: [PHASE_3_DUPLICATE_QUERY_SERVICE.md](./PHASE_3_DUPLICATE_QUERY_SERVICE.md)

---

### Phase 4: UI Integration & Match Display (2 weeks)
**Goal**: Add duplicate detection UI similar to Adobe's Content Credentials

**Key Deliverables**:
- DuplicateMatchesSection component
- MatchCard component
- Integration with VerificationResult
- API client integration

**See**: [PHASE_4_UI_INTEGRATION.md](./PHASE_4_UI_INTEGRATION.md)

---

### Phase 5: Metrics & Analytics (1-2 weeks)
**Goal**: Track and report metrics on registrations and verifications

**Key Deliverables**:
- Metrics collection service
- Metrics queries (using existing index table)
- Metrics API endpoint
- Optional metrics dashboard

**Metrics Tracked**:
- Total content registrations
- Publicly accessible content count
- Duplicate queries and matches
- Payment metrics (Phase 6)

**See**: [PHASE_5_METRICS_ANALYTICS.md](./PHASE_5_METRICS_ANALYTICS.md)

---

### Phase 6: X.402 Payment Integration (2-3 weeks)
**Goal**: Integrate duplicate detection with X.402 payment flow

**Key Deliverables**:
- Payment-gated duplicate query
- X.402 offer generation for duplicates
- Payment verification and unlock
- UI payment flow
- Payment metrics integration

**Dependencies**: EPIC 3 (X.402 + USDC) must be complete

**See**: [PHASE_6_X402_PAYMENT_INTEGRATION.md](./PHASE_6_X402_PAYMENT_INTEGRATION.md)

## Architecture Decision Records

### New ADRs Created

1. **ADR 028**: Two-Tier Storage Architecture (Object Storage + Postgres Index)
2. **ADR 029**: Entity/Custodian Envelope Pattern
3. **ADR 030**: Content Registrar DID Pattern
4. **ADR 031**: Why Object Storage Over Encrypted DB

**See**: [ADRS_SUMMARY.md](./ADRS_SUMMARY.md)

### Existing ADRs Referenced

- **ADR 001**: Entity-Native Architecture
- **ADR 005**: Storage Abstraction
- **ADR 006**: Duplicate Detection Strategy
- **ADR 018**: cheqd-studio Integration
- **ADR 020**: Proof Anchoring DLRs

## Database Schema

### OVE Objects Index (General Purpose)
```sql
CREATE TABLE ove_objects_index (
  id             TEXT PRIMARY KEY,
  entity_id      TEXT NOT NULL,
  custodian_id   TEXT NOT NULL,
  schema_uri     TEXT NOT NULL,
  storage_uri    TEXT NOT NULL UNIQUE,
  content_hash   TEXT,
  tags           TEXT[],
  labels         JSONB,
  projection     JSONB,
  -- ... timestamps, status, etc.
);
```

### Content Registration Index (Specialized)
```sql
CREATE TABLE content_registration_index (
  id UUID PRIMARY KEY,
  entity_id TEXT NOT NULL,
  custodian_id TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  perceptual_hash_soft TEXT,
  perceptual_hash_medium TEXT,
  perceptual_hash_precise TEXT,
  storage_uri TEXT NOT NULL UNIQUE,
  dlr_id TEXT NOT NULL UNIQUE,
  resource_id TEXT NOT NULL,
  is_publicly_accessible BOOLEAN DEFAULT FALSE,
  public_url TEXT,
  -- ... other fields
);
```

**Key Principle**: Database stores **only index metadata**. Full credentials live in object storage.

## Metrics Tracking

### Content Registration Metrics
- **Total Registrations**: `SELECT COUNT(*) FROM content_registration_index`
- **Publicly Accessible**: `SELECT COUNT(*) WHERE is_publicly_accessible = true`
- **By Entity**: `GROUP BY entity_id`
- **By Custodian**: `GROUP BY custodian_id`

### Verification Metrics
- **Duplicate Queries**: Tracked in application metrics
- **Matches Found**: Average per query
- **Exact vs Similar**: Count by match type

### Payment Metrics (Phase 6)
- **Payment-Gated Queries**: Queries requiring payment
- **Payment Completion Rate**: Completed / offered
- **Revenue**: Total revenue from duplicate access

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

## Risk Mitigation

### Technical Risks
- **DLR Query Performance**: Mitigated by Postgres index for fast local queries
- **Object Storage Sync**: Mitigated by transaction-like operations
- **Index Consistency**: Mitigated by idempotent operations and validation

### Security Risks
- **Custodian Compromise**: Mitigated by envelope encryption (see ADR 031)
- **Metadata Leakage**: Mitigated by minimal metadata in index
- **Access Control Bugs**: Mitigated by simple, dumb storage model

## Dependencies

### External Dependencies
- **cheqd-studio**: For DLR operations
- **MinIO/S3**: For object storage
- **Postgres**: For index
- **EPIC 3**: X.402 + USDC payment flow (for Phase 6)

### Internal Dependencies
- **ove-studio-client**: Cheqd Studio client
- **ove-storage**: Storage abstraction layer
- **ove-engine-core**: Core engine functionality

## Next Steps

1. **Review ADRs**: Technical review of proposed ADRs (028-031)
2. **Approve Architecture**: Get approval for two-tier storage approach
3. **Set Up Environment**: Configure MinIO + Postgres development environment
4. **Begin Phase 1**: Start database schema and object storage implementation

## References

- [Phase Documents](./README.md)
- [ADR Summary](./ADRS_SUMMARY.md)
- [EPIC 3 Stories](../epics/EPIC_3_STORIES.md)
- [ADR 006: Duplicate Detection Strategy](../governance/adrs/006-duplicate-detection.md)




