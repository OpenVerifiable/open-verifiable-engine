# Complete Duplicate Detection Implementation Plan

## 📋 Documents Created

### Phase Documents (6 phases)
1. **PHASE_1_DATABASE_AND_STORAGE.md** - Database schema & object storage setup
2. **PHASE_2_CONTENT_REGISTRATION_DLR.md** - Content Registration DLR storage
3. **PHASE_3_DUPLICATE_QUERY_SERVICE.md** - Duplicate query service implementation
4. **PHASE_4_UI_INTEGRATION.md** - UI components for match display
5. **PHASE_5_METRICS_ANALYTICS.md** - Metrics tracking and analytics
6. **PHASE_6_X402_PAYMENT_INTEGRATION.md** - Payment-gated duplicate access

### Planning Documents
- **README.md** - Overview and timeline
- **IMPLEMENTATION_PLAN.md** - Complete implementation guide
- **ADRS_SUMMARY.md** - Architecture Decision Records summary
- **INDEX.md** - Quick navigation index
- **COMPLETE_PLAN_SUMMARY.md** - This document

### Architecture Decision Records (4 new ADRs)
1. **ADR 028**: Two-Tier Storage Architecture (Object Storage + Postgres Index)
2. **ADR 029**: Entity/Custodian Envelope Pattern
3. **ADR 030**: Content Registrar DID Pattern
4. **ADR 031**: Why Object Storage Over Encrypted DB

## 🏗️ Architecture Overview

### Two-Tier Storage Pattern
```
┌─────────────────────────────────────────┐
│         OVE Envelope                    │
│  ┌───────────────────────────────────┐ │
│  │  Metadata (indexable)               │ │
│  │  - entity_id, custodian_id         │ │
│  │  - schema_uri, content_hash        │ │
│  │  - tags, labels, projection        │ │
│  └───────────────────────────────────┘ │
│  ┌───────────────────────────────────┐ │
│  │  payload_b64 (encrypted)          │ │
│  │  - Full credential/manifest       │ │
│  └───────────────────────────────────┘ │
└─────────────────────────────────────────┘
         ↓                    ↓
    Object Storage      Postgres Index
    (MinIO/S3/IPFS)     (metadata only)
```

### Content Registrar Flow
```
Content Registration Credential
  ↓
1. Store envelope in Object Storage
   → Get storage_uri
  ↓
2. Create DLR on Content Registrar DID
   → Store storage_uri reference
   → Get dlr_id
  ↓
3. Insert index entry in Postgres
   → Extract queryable fields
   → Link to storage_uri and dlr_id
```

### Duplicate Detection Flow
```
User Query (hash or perceptualHash)
  ↓
Query Postgres Index (fast filtering)
  ↓
Get storage_uri for matches
  ↓
Fetch Envelopes from Object Storage
  ↓
Resolve DIDs (get service endpoints)
  ↓
Return matches with full metadata
```

## 📊 Metrics Tracking

### Database Queries (No New Tables)
All metrics derived from existing `content_registration_index` table:

```sql
-- Total registrations
SELECT COUNT(*) FROM content_registration_index;

-- Publicly accessible
SELECT COUNT(*) WHERE is_publicly_accessible = true;

-- By entity
SELECT entity_id, COUNT(*) GROUP BY entity_id;

-- Public vs private ratio
SELECT 
  COUNT(*) FILTER (WHERE is_publicly_accessible = true) as public_count,
  COUNT(*) FILTER (WHERE is_publicly_accessible = false) as private_count,
  ROUND(100.0 * COUNT(*) FILTER (WHERE is_publicly_accessible = true) / COUNT(*), 2) as public_percentage
FROM content_registration_index;
```

### Metrics Categories
1. **Content Registration**: Total, by entity, by custodian, by status
2. **Public Accessibility**: Public count, public percentage, by entity
3. **Duplicate Detection**: Query count, matches found, exact vs similar
4. **X.402 Payments** (Phase 6): Payment-gated queries, completion rate, revenue

## 🔐 Security Model

### Compromised Custodian Scenario

**Object Storage + Index**:
- Attacker gets: Opaque ciphertext blobs + minimal metadata
- Attacker cannot: Decrypt content without entity keys
- Risk: Low (ciphertext + minimal metadata)

**Encrypted Document DB** (rejected):
- Attacker gets: Structured metadata for many users + potential plaintext
- Attacker can: Exploit bugs in decryption/permission logic
- Risk: Medium-High (structured data + potential plaintext)

**See ADR 031** for detailed security analysis.

## 🎯 Key Principles

1. **Minimal Database**: Only index metadata in Postgres, full data in object storage
2. **Entity/Custodian Separation**: Clear separation of ownership and storage
3. **Source of Truth**: Object storage holds full envelopes, Postgres is index only
4. **Portability**: Easy to move data between custodians
5. **Security**: Dumb storage + smart agents = smaller attack surface

## 📅 Timeline

| Phase | Duration | Dependencies |
|-------|----------|--------------|
| Phase 1 | 2-3 weeks | None |
| Phase 2 | 2-3 weeks | Phase 1 |
| Phase 3 | 2-3 weeks | Phase 2 |
| Phase 4 | 2 weeks | Phase 3 |
| Phase 5 | 1-2 weeks | Phase 4 |
| Phase 6 | 2-3 weeks | Phase 5, EPIC 3 |

**Total**: 11-16 weeks

## ✅ Next Steps

1. **Review ADRs 028-031**: Technical review and approval
2. **Set Up Development Environment**: 
   - MinIO instance
   - Postgres database
   - Development configuration
3. **Begin Phase 1**: 
   - Create database migrations
   - Set up object storage service
   - Implement index service
4. **Create Content Registrar DID**: On cheqd-testnet

## 📚 Related Documentation

- [EPIC 3 Stories](../epics/EPIC_3_STORIES.md) - X.402 payment integration
- [ADR 006: Duplicate Detection Strategy](../../governance/adrs/006-duplicate-detection.md) - Detection algorithms
- [Content Registration Schema](../../../DIF/credential-schemas/community-schemas/OriginVault/draft-schemas/content-registration/) - Credential schema

## 🎉 Success Criteria

### Technical
- ✅ Object storage configured and accessible
- ✅ Postgres schema with proper indexes
- ✅ Content Registration credentials stored as envelopes
- ✅ DLRs created on Cheqd Content Registrar DID
- ✅ Duplicate queries return full credential data
- ✅ UI displays matches similar to Adobe's Content Credentials

### Metrics
- ✅ Track total content registrations
- ✅ Track publicly accessible content
- ✅ Track duplicate queries and matches
- ✅ Track payment metrics (Phase 6)

### Security
- ✅ Envelope encryption prevents custodian from reading content
- ✅ Minimal metadata exposure in index
- ✅ DLRs provide verifiable proof of registration

---

**This plan provides a complete roadmap for implementing duplicate detection with Content Registrar integration, following OVE's minimal database and entity/custodian patterns.**




