# EPIC 2: Patreon-Gated Vaults - Quick Reference

**Status:** 📋 Ready for Implementation  
**Total Duration:** 9-14 weeks  
**Team Size:** 2-3 developers  
**Last Updated:** 2024-12-06

---

## 📁 Phase Documents

| Phase | Document | Duration | Status | Blockers |
|-------|----------|----------|--------|----------|
| **Phase 1** | [Vault Foundation](./EPIC_2_PHASE_1_VAULT_FOUNDATION.md) | 1-2 weeks | ⚠️ **START HERE** | None |
| **Phase 2** | [Patreon Integration](./EPIC_2_PHASE_2_PATREON_INTEGRATION.md) | 1-2 weeks | Ready | Phase 1 |
| **Phase 3** | [Access Control](./EPIC_2_PHASE_3_ACCESS_CONTROL.md) | 1-2 weeks | Ready | Phase 2 |
| **Phase 4** | [Evidence Bundles](./EPIC_2_PHASE_4_EVIDENCE_BUNDLES.md) | 2-3 weeks | Ready | Phase 3 |
| **Phase 5** | [Frontend & UX](./EPIC_2_PHASE_5_FRONTEND.md) | 2-3 weeks | Ready | Phases 1-4 |
| **Phase 6** | [X.402 Integration](./EPIC_2_PHASE_6_X402_INTEGRATION.md) | 1-2 weeks | Ready | Phase 5 + EPIC 3 |

**Master Plan:** [EPIC 2 Implementation Plan](./EPIC_2_IMPLEMENTATION_PLAN.md)

---

## ⚡ Quick Start Guide

### 1. **Before You Begin**

**Prerequisites:**
- [ ] EPIC 0 (Local Trust Cluster) - ✅ Complete
- [ ] EPIC 1 (PUT Core) - ✅ Complete
- [ ] EPIC 4 (Visual Risk Rubric) - ✅ Complete
- [ ] Development environment running (`ove start`)

**Recommended Parallel Work:**
- Developer 2: Complete EPIC 3 (X.402 + USDC)
- Developer 3: Polish EPIC 11 (Risk Dashboard - 90% done)

---

### 2. **Phase 1: Vault Foundation** (Week 1-2)

**Goal:** Complete EPIC 13 vault infrastructure

**Tickets:**
1. `13.1` - Vault DID Creation Service (3 days)
2. `13.2` - Hierarchical Storage Layout (2 days)
3. `13.3` - Access Control Infrastructure (3 days)

**Deliverables:**
- `packages/ove-vault-manager/` package
- Database migrations: 006, 007
- Vault DID creation working
- Storage hierarchy defined

**Key Files:**
```
packages/ove-vault-manager/src/
├── vault-did-service.ts
├── vault-storage.ts
└── access-control-service.ts
```

**Success Metric:** Vault DID created in <3 seconds

---

### 3. **Phase 2: Patreon Integration** (Week 3-4)

**Goal:** Complete Patreon OAuth and webhooks

**Tickets:**
1. `2.1.1` - OAuth Database Layer (3 days)
2. `2.2.1` - Webhook Event Handlers (4 days)
3. `2.3.1` - Vault-Patreon Integration (2 days)

**Deliverables:**
- Database migrations: 008, 009
- OAuth token storage with encryption
- Webhook processing working
- Auto vault creation on Patreon connect

**Key Files:**
```
apps/server-cloud/src/services/patreon/
├── oauth.ts (complete stub)
├── pledge-service.ts (new)
└── campaign.ts (already complete)
```

**Success Metric:** Webhook processed in <1 second

---

### 4. **Phase 3: Access Control** (Week 5-6)

**Goal:** Implement tier-based access checking

**Tickets:**
1. `2.4.1` - isPatronOf() Implementation (3 days)
2. `2.5.1` - Asset-to-Vault Mapping (3 days)
3. `2.6.1` - Vault Access API (3 days)

**Deliverables:**
- Database migration: 010
- `isPatronOf()` function with Redis caching
- Asset mapping with tier requirements
- Vault API endpoints

**Key Files:**
```
apps/server-cloud/src/services/vault/
├── access-control.ts
└── asset-mapper.ts
apps/server-cloud/src/routes/
└── vaults.ts
```

**Success Metric:** Access check <50ms (cached)

---

### 5. **Phase 4: Evidence Bundles** (Week 7-9)

**Goal:** Build tier-based evidence disclosure

**Tickets:**
1. `2.9.1` - Evidence Bundle System (4 days)
2. `2.10.1` - Disclosure Policy System (3 days)
3. `2.11.1` - Evidence Access Control (3 days)
4. `2.12.1` - Evidence API (2 days)

**Deliverables:**
- Database migrations: 011, 012
- 5 bundle types (public → forensic)
- Disclosure policies
- Evidence retrieval API

**Key Files:**
```
apps/server-cloud/src/services/vault/evidence/
├── bundles.ts
├── disclosure-policy.ts
└── x402-integration.ts (partial)
```

**Success Metric:** Bundle generation <1 second

---

### 6. **Phase 5: Frontend** (Week 10-12)

**Goal:** Build creator and patron UX

**Tickets:**
1. `2.7.1` - Patreon Unlock UI (3 days)
2. `2.8.1` - Vault Dashboard (5 days)
3. `2.9.1` - Provenance Viewer (4 days)
4. `2.10.1` - Policy Editor (4 days)

**Deliverables:**
- Complete frontend for EPIC 2
- OAuth flow UI
- Vault management dashboard
- Evidence visualization

**Key Files:**
```
apps/put-web/src/components/vault/
├── PatreonUnlock.tsx
├── ProvenanceViewer.tsx
└── DisclosurePolicyEditor.tsx
apps/put-web/src/pages/
├── PatreonVaultPage.tsx
└── PatreonCallbackPage.tsx
```

**Success Metric:** Vault unlock <5 seconds end-to-end

---

### 7. **Phase 6: X.402 Integration** (Week 13-14)

**Goal:** Integrate X.402 payment for forensic access

**Tickets:**
1. `2.15.1` - X.402 Evidence Integration (4 days)
2. `2.16.1` - E2E Testing (3 days)
3. `2.16.2` - Performance Testing (1 day)
4. `2.16.3` - Documentation (2 days)

**Deliverables:**
- Unified evidence access (Patreon + X.402)
- Comprehensive test suite
- Complete documentation
- Launch-ready system

**Key Files:**
```
apps/server-cloud/src/services/vault/evidence/
└── x402-integration.ts (complete)
apps/server-cloud/src/routes/
└── evidence.ts (unified endpoint)
```

**Success Metric:** X.402 payment → forensic access <5 seconds

---

## 🗄️ Database Migrations Summary

| Migration | Created In | Purpose | Tables |
|-----------|------------|---------|--------|
| **006** | Phase 1 | Vault DIDs | `vaults`, `vault_control_keys` |
| **007** | Phase 1 | Access Control | `vault_access_rules`, `vault_permissions`, `vault_access_log` |
| **008** | Phase 2 | Patreon Tokens | `patreon_tokens` |
| **009** | Phase 2 | Patreon Pledges | `patreon_pledges`, `patreon_pledge_history`, `vault_campaign_mappings` |
| **010** | Phase 3 | Vault Assets | `vault_assets` |
| **011** | Phase 4 | Evidence Bundles | `evidence_bundles`, `evidence_bundle_definitions` |
| **012** | Phase 4 | Disclosure Policies | `disclosure_policies`, `tier_evidence_mappings` |

**Total New Tables:** 12 tables across 7 migrations

---

## 📦 Packages Created

### New Packages

```
packages/
└── ove-vault-manager/          # Created in Phase 1
    ├── src/
    │   ├── vault-did-service.ts
    │   ├── vault-storage.ts
    │   ├── access-control-service.ts
    │   └── index.ts
    ├── package.json
    └── tsconfig.json
```

### Extended Packages

- `@ove/storage` - ObjectStorageService extended with vault paths
- `apps/server-cloud` - New routes and services
- `apps/put-web` - New UI components and pages

---

## 🧪 Testing Checklist

### Unit Tests
- [ ] VaultDIDService (>90%)
- [ ] VaultStorageService (>90%)
- [ ] AccessControlService (>90%)
- [ ] PatreonOAuthService (>90%)
- [ ] PatreonPledgeService (>90%)
- [ ] EvidenceBundleService (>90%)
- [ ] All UI components (>85%)

### Integration Tests
- [ ] Patreon OAuth flow
- [ ] Webhook processing
- [ ] Vault creation
- [ ] Access control
- [ ] Evidence bundle generation
- [ ] API endpoints

### E2E Tests
- [ ] Creator connects Patreon
- [ ] Patron unlocks vault
- [ ] Evidence disclosure
- [ ] X.402 payment access
- [ ] Unified access flow

### Performance Tests
- [ ] 1000 access checks/second
- [ ] 100 bundles/second
- [ ] <3 second vault creation
- [ ] <500ms evidence API

---

## 📊 Success Metrics

### Technical Metrics
- ✅ Code coverage: >85%
- ✅ All tests passing
- ✅ API response times met
- ✅ Zero critical bugs

### Business Metrics
- ✅ Creator can set up vault in <5 minutes
- ✅ Patron can unlock in <10 seconds
- ✅ Evidence bundles show progressive value
- ✅ X.402 integration working

### User Experience Metrics
- ✅ Mobile-friendly (100% responsive)
- ✅ Accessible (WCAG 2.1 AA)
- ✅ Error states handled
- ✅ Loading states smooth

---

## 🚀 Launch Readiness

### Pre-Launch Checklist

**Technical:**
- [ ] All 6 phases complete
- [ ] All migrations tested on staging
- [ ] Performance benchmarks met
- [ ] Security audit passed
- [ ] Monitoring configured
- [ ] Backup procedures tested

**Business:**
- [ ] Creator onboarding guide published
- [ ] Patron user guide published
- [ ] Support team trained
- [ ] FAQ published
- [ ] Beta users identified (10-20 creators)

**Operational:**
- [ ] Deployment runbook complete
- [ ] Rollback plan documented
- [ ] On-call rotation established
- [ ] Incident response plan ready

### Rollout Plan

**Week 1-2:** Limited beta (10 creators)  
**Week 3-4:** Expanded beta (50 creators)  
**Week 5+:** General availability

---

## 📞 Support & Resources

### Documentation
- [EPIC 2 Stories](./EPIC_2_STORIES.md) - User stories and requirements
- [Implementation Plan](./EPIC_2_IMPLEMENTATION_PLAN.md) - Master plan
- Phase docs (see table above)

### Related Epics
- [EPIC 1](./EPIC_1_STORIES.md) - PUT Core (foundation)
- [EPIC 3](./EPIC_3_STORIES.md) - X.402 Payment (required for Phase 6)
- [EPIC 13](./EPIC_13_STORIES.md) - Producer Vaults (completed in Phase 1)

### External References
- Patreon API Documentation: https://docs.patreon.com/
- X.402 Specification: (reference from EPIC 3)
- Vault storage ADR: `governance/adrs/028-two-tier-storage-architecture.md`

---

## ⚡ TL;DR

**Start Here:**
1. Read [Phase 1 doc](./EPIC_2_PHASE_1_VAULT_FOUNDATION.md)
2. Complete Phase 1 tickets (3 tickets, 8 days)
3. Proceed sequentially through phases

**Critical Path:**
- Phase 1 blocks everything
- Phases 2-4 must be sequential
- Phase 5 (Frontend) can partially overlap Phase 4
- Phase 6 requires EPIC 3 complete

**First Milestone:** Phase 3 complete = Core functionality working (5-6 weeks)  
**Second Milestone:** Phase 5 complete = Full UX ready (9-11 weeks)  
**Final Milestone:** Phase 6 complete = Production ready (11-14 weeks)

---

**Questions?** See [EPIC_2_IMPLEMENTATION_PLAN.md](./EPIC_2_IMPLEMENTATION_PLAN.md) for full details.


