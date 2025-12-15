# EPIC 2: Patreon-Gated Vaults - Complete Implementation Plan

**Epic:** EPIC 2 - Patreon-Gated Vaults  
**Status:** 📋 Planning Complete  
**Total Duration:** 9-14 weeks (2-3.5 months)  
**Team Size:** 2-3 developers

---

## 📋 Executive Summary

This document provides the master implementation plan for EPIC 2: Patreon-Gated Vaults, which enables creators to host private vaults where paying Patreon supporters can access verified content and tier-based provenance evidence.

**Strategic Value:** Creates the first human + machine provenance economy by unifying:
- **Human Access** (Patreon tiers) → Content + evidence visibility
- **Machine Access** (X.402 payment) → Forensic-level evidence access

---

## 🎯 Epic Goals

1. ✅ Enable Patreon OAuth integration for creators
2. ✅ Automatically create and manage vaults linked to Patreon campaigns
3. ✅ Implement tier-based access control for content and evidence
4. ✅ Create evidence bundle system with 5 disclosure levels
5. ✅ Build frontend UX for creators and patrons
6. ✅ Integrate with X.402 for machine verifier access

---

## 📊 Phase Overview

| Phase | Duration | Focus | Status | Dependencies |
|-------|----------|-------|--------|--------------|
| **[Phase 1](./EPIC_2_PHASE_1_VAULT_FOUNDATION.md)** | 1-2 weeks | Vault Foundation (EPIC 13) | ⚠️ **BLOCKER** | None |
| **[Phase 2](./EPIC_2_PHASE_2_PATREON_INTEGRATION.md)** | 1-2 weeks | Patreon OAuth & Webhooks | 🟡 Ready | Phase 1 |
| **[Phase 3](./EPIC_2_PHASE_3_ACCESS_CONTROL.md)** | 1-2 weeks | Access Control & Tiers | 🟡 Ready | Phase 2 |
| **[Phase 4](./EPIC_2_PHASE_4_EVIDENCE_BUNDLES.md)** | 2-3 weeks | Evidence Bundles | 🟡 Ready | Phase 3 |
| **[Phase 5](./EPIC_2_PHASE_5_FRONTEND.md)** | 2-3 weeks | Frontend & UX | 🟡 Ready | Phases 1-4 |
| **[Phase 6](./EPIC_2_PHASE_6_X402_INTEGRATION.md)** | 1-2 weeks | X.402 Integration & Polish | 🟡 Ready | Phase 5 + EPIC 3 |

---

## 📁 Phase Documents

### Phase 1: Vault Foundation (EPIC 13 Completion)
**File:** `EPIC_2_PHASE_1_VAULT_FOUNDATION.md`  
**Duration:** 8-10 days

**Key Deliverables:**
- Vault DID creation service
- Hierarchical vault storage layout
- Basic access control infrastructure
- Database migrations 006-007

**Tickets:**
- 13.1: Vault DID Creation Service (3 days)
- 13.2: Hierarchical Vault Storage (2 days)
- 13.3: Access Control Infrastructure (3 days)

---

### Phase 2: Patreon Integration Foundation
**File:** `EPIC_2_PHASE_2_PATREON_INTEGRATION.md`  
**Duration:** 9-10 days

**Key Deliverables:**
- Complete Patreon OAuth database layer
- Webhook event handlers
- Vault-Patreon integration service
- Database migrations 008-009

**Tickets:**
- 2.1.1: Patreon OAuth Database Layer (3 days)
- 2.2.1: Webhook Event Handlers (4 days)
- 2.3.1: Vault-Patreon Integration (2 days)

---

### Phase 3: Access Control & Tier Management
**File:** `EPIC_2_PHASE_3_ACCESS_CONTROL.md`  
**Duration:** 9 days

**Key Deliverables:**
- `isPatronOf()` implementation
- Asset-to-vault mapping
- Vault access API endpoints
- Database migration 010

**Tickets:**
- 2.4.1: isPatronOf() Implementation (3 days)
- 2.5.1: Asset-to-Vault Mapping (3 days)
- 2.6.1: Vault Access API Endpoints (3 days)

---

### Phase 4: Evidence Bundles & Disclosure
**File:** `EPIC_2_PHASE_4_EVIDENCE_BUNDLES.md`  
**Duration:** 12 days

**Key Deliverables:**
- Evidence bundle system (5 types)
- Disclosure policy system
- Evidence access control
- Evidence retrieval API
- Database migrations 011-012

**Tickets:**
- 2.9.1: Evidence Bundle System (4 days)
- 2.10.1: Disclosure Policy System (3 days)
- 2.11.1: Evidence Access Control Integration (3 days)
- 2.12.1: Evidence Retrieval API (2 days)

---

### Phase 5: Frontend & UX
**File:** `EPIC_2_PHASE_5_FRONTEND.md`  
**Duration:** 16 days

**Key Deliverables:**
- Patreon unlock UI component
- Vault dashboard page
- Provenance viewer component
- Disclosure policy editor

**Tickets:**
- 2.7.1: Patreon Unlock UI (3 days)
- 2.8.1: Vault Dashboard Page (5 days)
- 2.9.1: Provenance Viewer Component (4 days)
- 2.10.1: Disclosure Policy Editor (4 days)

---

### Phase 6: X.402 Integration & Polish
**File:** `EPIC_2_PHASE_6_X402_INTEGRATION.md`  
**Duration:** 9 days

**Key Deliverables:**
- X.402 evidence integration
- Forensic bundle access via payment
- E2E testing
- Documentation

**Tickets:**
- 2.15.1: X.402 Evidence Integration (4 days)
- 2.16.1: E2E Testing & Documentation (5 days)

---

## 🗂️ Database Schema Summary

### Migrations Created

1. **006-vault-dids.sql** (Phase 1)
   - `vaults` table
   - `vault_control_keys` table

2. **007-vault-access-rules.sql** (Phase 1)
   - `vault_access_rules` table
   - `vault_permissions` table
   - `vault_access_log` table

3. **008-patreon-tokens.sql** (Phase 2)
   - `patreon_tokens` table (encrypted storage)

4. **009-patreon-pledges.sql** (Phase 2)
   - `patreon_pledges` table
   - `patreon_pledge_history` table
   - `vault_campaign_mappings` table

5. **010-vault-assets.sql** (Phase 3)
   - `vault_assets` table

6. **011-evidence-bundles.sql** (Phase 4)
   - `evidence_bundles` table
   - `evidence_bundle_definitions` table

7. **012-disclosure-policies.sql** (Phase 4)
   - `disclosure_policies` table
   - `tier_evidence_mappings` table

---

## 📦 Package Structure

### New Packages Created

```
packages/
├── ove-vault-manager/          # Phase 1
│   ├── src/
│   │   ├── vault-did-service.ts
│   │   ├── vault-storage.ts
│   │   ├── access-control-service.ts
│   │   └── index.ts
│   └── package.json
```

### Services Created

```
apps/server-cloud/src/services/
├── patreon/                    # Phase 2
│   ├── oauth.ts               # Complete
│   ├── campaign.ts            # Complete
│   ├── pledge-service.ts      # New
│   └── index.ts
├── vault/                     # Phases 1-4
│   ├── patreon-vault.ts       # Phase 2
│   ├── access-control.ts      # Phase 3
│   ├── asset-mapper.ts        # Phase 3
│   └── evidence/              # Phase 4
│       ├── bundles.ts
│       ├── disclosure-policy.ts
│       └── x402-integration.ts # Phase 6
```

### Frontend Components

```
apps/put-web/src/
├── components/vault/           # Phase 5
│   ├── PatreonUnlock.tsx
│   ├── ProvenanceViewer.tsx
│   └── DisclosurePolicyEditor.tsx
└── pages/                     # Phase 5
    └── PatreonVaultPage.tsx
```

---

## 🎯 Critical Path

### Must Complete in Order

1. **Phase 1** → Blocks everything
2. **Phase 1** → **Phase 2** → **Phase 3** → **Phase 4**
3. **Phases 1-4** → **Phase 5** (Frontend)
4. **EPIC 3 (X.402)** + **Phase 5** → **Phase 6**

### Parallel Work Opportunities

While **Developer 1** works on Phase 1-4:
- **Developer 2** can complete **EPIC 3** (X.402 + USDC)
- **Developer 3** can complete **EPIC 11** (Risk Dashboard - 90% done)
- **Developer 3** can complete **EPIC 5** (C2PA Polish - 75% done)

---

## 📊 Resource Allocation

### Recommended Team

**2-3 Developers:**

#### Developer 1: Backend (Vault & Patreon)
- Phase 1: Vault Foundation (2 weeks)
- Phase 2: Patreon Integration (2 weeks)
- Phase 3: Access Control (2 weeks)
- **Total:** 6 weeks

#### Developer 2: Backend (Evidence & Integration)
- EPIC 3: X.402 Payment (4 weeks, parallel)
- Phase 4: Evidence Bundles (2 weeks)
- Phase 6: X.402 Integration (1 week)
- **Total:** 7 weeks

#### Developer 3: Frontend
- Phase 5: Frontend & UX (3 weeks)
- Polish EPIC 11 Dashboard (1 week, earlier)
- Polish EPIC 5 C2PA (1 week, earlier)
- **Total:** 5 weeks

---

## 📈 Timeline Visualization

```
Week 1-2:   [Phase 1: Vault Foundation]                    Dev 1
            [EPIC 11 Polish + EPIC 5 Polish]                Dev 3

Week 3-4:   [Phase 2: Patreon Integration]                 Dev 1
            [EPIC 3: X.402 Payment (Start)]                Dev 2

Week 5-6:   [Phase 3: Access Control]                      Dev 1
            [EPIC 3: X.402 Payment (Continue)]             Dev 2

Week 7-8:   [Phase 4: Evidence Bundles]                    Dev 1
            [EPIC 3: X.402 Payment (Finish)]               Dev 2

Week 9-11:  [Phase 4: Evidence Bundles (Finish)]           Dev 1
            [Phase 5: Frontend & UX (Start)]               Dev 3

Week 12-13: [Phase 5: Frontend & UX (Continue)]            Dev 3
            [Phase 6: X.402 Integration (Start)]           Dev 2

Week 14:    [Phase 6: Testing & Polish]                    All
```

---

## ✅ Success Metrics

### Technical Metrics

- ✅ Code coverage: >85%
- ✅ API response time: <200ms
- ✅ Vault creation: <3 seconds
- ✅ Access check (cached): <50ms
- ✅ All migrations successful
- ✅ Zero critical security issues

### Business Metrics

- ✅ Patreon vault created in <3 seconds
- ✅ Evidence bundles generated in <1 second
- ✅ Patron can unlock vault in <5 seconds
- ✅ Creator can configure policies in <2 minutes
- ✅ X.402 forensic access working

### Quality Metrics

- ✅ All tests passing
- ✅ TypeScript strict mode compliant
- ✅ ESLint warnings resolved
- ✅ Documentation complete
- ✅ Security audit passed

---

## 🚨 Risk Mitigation

### Technical Risks

| Risk | Impact | Mitigation |
|------|--------|------------|
| Phase 1 delays | **High** - Blocks everything | Start immediately, prioritize ruthlessly |
| Patreon API changes | **Medium** | Version lock, comprehensive error handling |
| Evidence bundle complexity | **Medium** | Iterative approach, start with 2 tiers |
| X.402 integration complexity | **Medium** | Complete EPIC 3 first as separate work stream |

### Dependency Risks

| Dependency | Risk | Mitigation |
|------------|------|------------|
| EPIC 13 incomplete | **Critical** | Phase 1 completes it |
| EPIC 3 (X.402) delay | **Low** | Phase 6 can be deferred |
| Patreon API access | **Low** | Already have connector in Logto |

---

## 📝 Testing Strategy

### Unit Tests
- All services: >90% coverage
- All components: >85% coverage
- Database migrations: 100% tested

### Integration Tests
- Patreon OAuth flow
- Webhook processing
- Vault creation and access
- Evidence bundle generation
- API endpoints

### E2E Tests
- Creator connects Patreon
- Creator configures vault
- Patron unlocks vault
- Patron views tier-appropriate evidence
- X.402 payment unlocks forensic bundle

### Performance Tests
- Access control: 1000 checks/second
- Evidence generation: 100 bundles/second
- Vault creation: <3 seconds
- Database queries: <100ms

---

## 📚 Documentation Deliverables

### Developer Documentation
- [ ] API reference (OpenAPI/Swagger)
- [ ] Database schema documentation
- [ ] Service architecture diagrams
- [ ] Integration guide for X.402
- [ ] Testing guide

### User Documentation
- [ ] Creator setup guide (Patreon connection)
- [ ] Vault management guide
- [ ] Disclosure policy configuration guide
- [ ] Patron unlock guide
- [ ] Troubleshooting guide

### Operations Documentation
- [ ] Deployment guide
- [ ] Migration runbook
- [ ] Monitoring and alerting setup
- [ ] Backup and recovery procedures
- [ ] Security best practices

---

## 🔄 Rollout Strategy

### Development
1. Week 1-2: Phase 1 complete
2. Week 3-4: Phase 2 complete
3. Week 5-6: Phase 3 complete
4. Week 7-9: Phase 4 complete

### Staging
1. Week 10: Deploy Phases 1-4 to staging
2. Week 11-12: QA and bug fixes
3. Week 12-13: Phase 5 (Frontend) to staging

### Production
1. Week 14: Limited beta (10 creators)
2. Week 15: Expanded beta (50 creators)
3. Week 16: General availability

---

## 🎉 Launch Readiness Checklist

### Technical Readiness
- [ ] All 6 phases complete
- [ ] All migrations tested on production-like environment
- [ ] Load testing passed
- [ ] Security audit completed
- [ ] Monitoring and alerts configured
- [ ] Backup procedures tested
- [ ] Rollback plan documented

### Business Readiness
- [ ] Creator onboarding guide complete
- [ ] Support team trained
- [ ] FAQ published
- [ ] Launch communication prepared
- [ ] Beta feedback incorporated
- [ ] Pricing model finalized (if applicable)

### Operational Readiness
- [ ] On-call rotation established
- [ ] Incident response plan documented
- [ ] Performance baselines established
- [ ] Monitoring dashboards created
- [ ] SLA targets defined

---

## 📞 Support & Escalation

### Development Team Contacts
- **Phase 1-3 Lead:** TBD
- **Phase 4-6 Lead:** TBD
- **Frontend Lead:** TBD
- **Technical Lead:** TBD

### Escalation Path
1. Developer → Technical Lead
2. Technical Lead → Engineering Manager
3. Engineering Manager → CTO

---

## 🔗 Related Documents

- [EPIC 2 Stories](./EPIC_2_STORIES.md) - User stories and requirements
- [EPIC 3 Stories](./EPIC_3_STORIES.md) - X.402 Payment integration
- [EPIC 13 Stories](./EPIC_13_STORIES.md) - Producer Vaults infrastructure
- [ROADMAP.md](../roadmaps/ROADMAP.md) - Overall product roadmap

---

## ✅ Definition of Done

### Phase Complete
- [ ] All tickets delivered
- [ ] All tests passing
- [ ] Code reviewed and merged
- [ ] Documentation updated
- [ ] Demo prepared

### Epic Complete
- [ ] All 6 phases complete
- [ ] E2E tests passing
- [ ] Performance targets met
- [ ] Security audit passed
- [ ] Documentation published
- [ ] Deployed to production
- [ ] Beta users onboarded
- [ ] Feedback loop established

---

**Last Updated:** 2024-12-06  
**Status:** Planning Complete  
**Next Action:** Begin Phase 1 implementation


