# EPIC 2: Patreon-Gated Vaults - Visual Roadmap

**Epic:** EPIC 2 - Patreon-Gated Vaults  
**Created:** 2024-12-06  
**Status:** 📋 Ready for Implementation

---

## 🗺️ Implementation Roadmap

```
┌─────────────────────────────────────────────────────────────────────┐
│                    EPIC 2: PATREON-GATED VAULTS                     │
│                         (9-14 weeks total)                          │
└─────────────────────────────────────────────────────────────────────┘

                              ↓

┌─────────────────────────────────────────────────────────────────────┐
│  Phase 1: Vault Foundation (EPIC 13 Completion)                     │
│  Duration: 1-2 weeks | Blockers: None | Status: ⚠️ CRITICAL START   │
├─────────────────────────────────────────────────────────────────────┤
│  📋 Tickets:                                                         │
│    • 13.1 - Vault DID Creation Service (3d)                         │
│    • 13.2 - Hierarchical Storage Layout (2d)                        │
│    • 13.3 - Access Control Infrastructure (3d)                      │
│                                                                      │
│  📦 Deliverables:                                                    │
│    • packages/ove-vault-manager/ package                            │
│    • Migrations: 006-vault-dids.sql, 007-vault-access-rules.sql    │
│    • Vault DID creation working (<3s)                               │
│    • Storage hierarchy: vault/{id}/content|evidence|credentials     │
└─────────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────────┐
│  Phase 2: Patreon Integration Foundation                            │
│  Duration: 1-2 weeks | Blockers: Phase 1 | Status: 🟡 Ready         │
├─────────────────────────────────────────────────────────────────────┤
│  📋 Tickets:                                                         │
│    • 2.1.1 - Patreon OAuth Database Layer (3d)                      │
│    • 2.2.1 - Webhook Event Handlers (4d)                            │
│    • 2.3.1 - Vault-Patreon Integration (2d)                         │
│                                                                      │
│  📦 Deliverables:                                                    │
│    • OAuth token storage (encrypted, AES-256-GCM)                   │
│    • Pledge event processing (create/update/delete)                 │
│    • Migrations: 008-patreon-tokens.sql, 009-patreon-pledges.sql   │
│    • Auto vault creation on Patreon connect                         │
└─────────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────────┐
│  Phase 3: Access Control & Tier Management                          │
│  Duration: 1-2 weeks | Blockers: Phase 2 | Status: 🟡 Ready         │
├─────────────────────────────────────────────────────────────────────┤
│  📋 Tickets:                                                         │
│    • 2.4.1 - isPatronOf() Implementation (3d)                       │
│    • 2.5.1 - Asset-to-Vault Mapping (3d)                            │
│    • 2.6.1 - Vault Access API Endpoints (3d)                        │
│                                                                      │
│  📦 Deliverables:                                                    │
│    • isPatronOf() with Redis caching (<50ms)                        │
│    • Asset mapping with content + evidence tiers                    │
│    • Migration: 010-vault-assets.sql                                │
│    • Vault API: GET/POST vaults/:id/assets                          │
└─────────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────────┐
│  Phase 4: Evidence Bundles & Disclosure                             │
│  Duration: 2-3 weeks | Blockers: Phase 3 | Status: 🟡 Ready         │
├─────────────────────────────────────────────────────────────────────┤
│  📋 Tickets:                                                         │
│    • 2.9.1 - Evidence Bundle System (4d)                            │
│    • 2.10.1 - Disclosure Policy System (3d)                         │
│    • 2.11.1 - Evidence Access Control (3d)                          │
│    • 2.12.1 - Evidence Retrieval API (2d)                           │
│                                                                      │
│  📦 Deliverables:                                                    │
│    • 5 bundle types: public → supporter-lite → pro → master →       │
│      forensic                                                        │
│    • Tier → bundle mapping policies                                 │
│    • Migrations: 011-evidence-bundles.sql, 012-disclosure-policies  │
│    • Evidence API with tier filtering                               │
└─────────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────────┐
│  Phase 5: Frontend & UX                                             │
│  Duration: 2-3 weeks | Blockers: Phases 1-4 | Status: 🟡 Ready      │
├─────────────────────────────────────────────────────────────────────┤
│  📋 Tickets:                                                         │
│    • 2.7.1 - Patreon Unlock UI Component (3d)                       │
│    • 2.8.1 - Vault Dashboard Page (5d)                              │
│    • 2.9.1 - Provenance Viewer Component (4d)                       │
│    • 2.10.1 - Disclosure Policy Editor (4d)                         │
│                                                                      │
│  📦 Deliverables:                                                    │
│    • PatreonUnlock.tsx component                                    │
│    • PatreonVaultPage.tsx (full dashboard)                          │
│    • ProvenanceViewer.tsx (tier-based display)                      │
│    • DisclosurePolicyEditor.tsx (visual policy builder)             │
└─────────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────────┐
│  Phase 6: X.402 Integration & Polish (FINAL)                        │
│  Duration: 1-2 weeks | Blockers: Phase 5 + EPIC 3 | Status: 🟡 Ready│
├─────────────────────────────────────────────────────────────────────┤
│  📋 Tickets:                                                         │
│    • 2.15.1 - X.402 Evidence Integration (4d)                       │
│    • 2.16.1 - E2E Testing & Documentation (5d)                      │
│                                                                      │
│  📦 Deliverables:                                                    │
│    • Unified access (Patreon OR X.402)                              │
│    • Forensic bundle via payment                                    │
│    • Complete test suite (>85% coverage)                            │
│    • Launch documentation                                           │
│                                                                      │
│  🎊 EPIC 2 COMPLETE!                                                 │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 🎯 Critical Dependencies

```
EPIC 1 (PUT Core)          ✅ Complete
      ↓
EPIC 4 (Risk Rubric)       ✅ Complete
      ↓
      ├─→ EPIC 13 (Vaults) ──→ Phase 1 (Vault Foundation) ⚠️ START HERE
      │                              ↓
      │                         Phase 2 (Patreon Integration)
      │                              ↓
      │                         Phase 3 (Access Control)
      │                              ↓
      │                         Phase 4 (Evidence Bundles)
      │                              ↓
      │                         Phase 5 (Frontend & UX)
      │                              ↓
      └─→ EPIC 3 (X.402) ──────→ Phase 6 (X.402 Integration)
                                      ↓
                                 ✅ EPIC 2 COMPLETE
```

---

## 📊 Evidence Bundle Progression

```
┌──────────────┐
│    PUBLIC    │  Everyone (Free)
│              │  • Asset hash, timestamp, PoU summary
└──────────────┘
       ↓
┌──────────────┐
│ SUPPORTER-   │  Patreon Tier 1
│    LITE      │  + Duplicate count, flags summary, trust score
└──────────────┘
       ↓
┌──────────────┐
│ SUPPORTER-   │  Patreon Tier 2
│    PRO       │  + Duplicate matches, partial EXIF, C2PA present
└──────────────┘
       ↓
┌──────────────┐
│ SUPPORTER-   │  Patreon Tier 3
│   MASTER     │  + Full provenance, C2PA summary, risk analysis
└──────────────┘
       ↓
┌──────────────┐
│   FORENSIC   │  X.402 Payment Only
│              │  + Full TrustRecord, full EXIF, device metadata
└──────────────┘
```

---

## 🏗️ Architecture Layers

```
┌─────────────────────────────────────────────────────────────┐
│                        FRONTEND LAYER                        │
│  apps/put-web/src/                                           │
│  ├── pages/PatreonVaultPage.tsx                             │
│  └── components/vault/                                       │
│      ├── PatreonUnlock.tsx                                   │
│      ├── ProvenanceViewer.tsx                                │
│      └── DisclosurePolicyEditor.tsx                          │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                         API LAYER                            │
│  apps/server-cloud/src/routes/                               │
│  ├── vaults.ts (vault CRUD, asset management)                │
│  ├── patreon.ts (OAuth, status)                              │
│  ├── patreon-webhook.ts (event processing)                   │
│  └── evidence.ts (unified evidence access)                   │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                       SERVICE LAYER                          │
│  apps/server-cloud/src/services/                             │
│  ├── patreon/                                                │
│  │   ├── oauth.ts                                            │
│  │   ├── campaign.ts                                         │
│  │   └── pledge-service.ts                                   │
│  └── vault/                                                  │
│      ├── patreon-vault.ts                                    │
│      ├── access-control.ts                                   │
│      ├── asset-mapper.ts                                     │
│      └── evidence/                                           │
│          ├── bundles.ts                                      │
│          ├── disclosure-policy.ts                            │
│          └── x402-integration.ts                             │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                    INFRASTRUCTURE LAYER                      │
│  packages/ove-vault-manager/src/                             │
│  ├── vault-did-service.ts                                    │
│  ├── vault-storage.ts                                        │
│  └── access-control-service.ts (base)                        │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                      PERSISTENCE LAYER                       │
│  Postgres (12 new tables) + S3 (vault hierarchy)             │
│  ├── vaults                                                  │
│  ├── vault_access_rules                                      │
│  ├── vault_permissions                                       │
│  ├── patreon_tokens (encrypted)                              │
│  ├── patreon_pledges                                         │
│  ├── vault_assets                                            │
│  └── evidence_bundles                                        │
└─────────────────────────────────────────────────────────────┘
```

---

## 🗓️ Sprint Calendar

### Month 1: Backend Foundation

**Week 1-2: Phase 1 (Vault Foundation)**
```
Mon-Tue:  Ticket 13.1 (Vault DID Creation)
Wed-Thu:  Ticket 13.2 (Storage Layout)
Fri-Mon:  Ticket 13.3 (Access Control)
Tue:      Testing & Integration
Wed:      Code Review & Merge
```

**Week 3-4: Phase 2 (Patreon Integration)**
```
Mon-Wed:  Ticket 2.1.1 (OAuth Database)
Thu-Tue:  Ticket 2.2.1 (Webhook Handlers)
Wed-Thu:  Ticket 2.3.1 (Vault-Patreon Link)
Fri:      Testing & Integration
```

### Month 2: Access & Evidence

**Week 5-6: Phase 3 (Access Control)**
```
Mon-Wed:  Ticket 2.4.1 (isPatronOf)
Thu-Mon:  Ticket 2.5.1 (Asset Mapping)
Tue-Thu:  Ticket 2.6.1 (Vault API)
Fri:      Integration Testing
```

**Week 7-9: Phase 4 (Evidence Bundles)**
```
Mon-Thu:  Ticket 2.9.1 (Bundle System)
Fri-Tue:  Ticket 2.10.1 (Disclosure Policies)
Wed-Fri:  Ticket 2.11.1 (Access Control)
Mon-Tue:  Ticket 2.12.1 (Evidence API)
Wed-Fri:  Integration Testing
```

### Month 3: Frontend & Polish

**Week 10-12: Phase 5 (Frontend)**
```
Mon-Wed:  Ticket 2.7.1 (Unlock UI)
Thu-Mon:  Ticket 2.8.1 (Dashboard)
Tue-Fri:  Ticket 2.9.1 (Provenance Viewer)
Mon-Thu:  Ticket 2.10.1 (Policy Editor)
Fri:      UI Testing
```

**Week 13-14: Phase 6 (X.402 & Launch)**
```
Mon-Thu:  Ticket 2.15.1 (X.402 Integration)
Fri-Tue:  Ticket 2.16.1 (E2E Testing)
Wed-Thu:  Ticket 2.16.3 (Documentation)
Fri:      Launch Prep
```

---

## 💼 Resource Allocation

```
Developer 1 (Backend - Vault/Patreon)
├── Week 1-2:  Phase 1
├── Week 3-4:  Phase 2
├── Week 5-6:  Phase 3
└── Week 7-9:  Phase 4 (Bundles)

Developer 2 (Backend - X.402/Integration)
├── Week 1-4:  EPIC 3 (X.402 + USDC) [Parallel]
├── Week 5-6:  Support Phase 3
├── Week 7-9:  Phase 4 (Policies)
└── Week 13-14: Phase 6 (Integration)

Developer 3 (Frontend)
├── Week 1-2:  EPIC 11 Polish (Risk Dashboard)
├── Week 3-4:  EPIC 5 Polish (C2PA Production)
├── Week 5-9:  Design preparation
└── Week 10-12: Phase 5 (Full Frontend)
```

---

## 🎯 Milestone Gates

### Milestone 1: Vault Infrastructure (End of Phase 1)
**Date:** Week 2  
**Criteria:**
- [ ] Vault DID creation functional
- [ ] Storage hierarchy working
- [ ] Access control primitives ready
- [ ] Migrations tested
- [ ] Demo: Create vault DID in <3 seconds

**Gate Decision:** ✅ Proceed to Phase 2 | ⚠️ Fix blockers first

---

### Milestone 2: Patreon Integration (End of Phase 3)
**Date:** Week 6  
**Criteria:**
- [ ] OAuth flow working
- [ ] Webhooks processing
- [ ] isPatronOf() functional
- [ ] Assets mappable to vaults
- [ ] API endpoints live
- [ ] Demo: Full Patreon connect → vault access flow

**Gate Decision:** ✅ Proceed to Phase 4 | ⚠️ Fix critical bugs

---

### Milestone 3: Evidence System (End of Phase 4)
**Date:** Week 9  
**Criteria:**
- [ ] 5 bundle types generating
- [ ] Disclosure policies configurable
- [ ] Evidence API working
- [ ] Tier-based access functional
- [ ] Demo: Show different evidence for different tiers

**Gate Decision:** ✅ Proceed to Phase 5 | ⚠️ Fix evidence generation issues

---

### Milestone 4: Complete UX (End of Phase 5)
**Date:** Week 12  
**Criteria:**
- [ ] All frontend components done
- [ ] OAuth flow UI smooth
- [ ] Dashboard functional
- [ ] Evidence viewer beautiful
- [ ] Policy editor intuitive
- [ ] Demo: Full creator and patron flows

**Gate Decision:** ✅ Proceed to Phase 6 | ⚠️ Fix UX issues

---

### Milestone 5: Production Ready (End of Phase 6)
**Date:** Week 14  
**Criteria:**
- [ ] X.402 integration complete
- [ ] All tests passing (>85%)
- [ ] Documentation complete
- [ ] Security audit passed
- [ ] Performance targets met
- [ ] Demo: Full human + machine access flow

**Gate Decision:** ✅ Launch to beta | ⚠️ Address critical issues

---

## 📈 Progress Tracking Dashboard

### Weekly Status Format

```markdown
## EPIC 2 - Week X Status

**Current Phase:** Phase N - [Name]  
**Week Progress:** X/Y tickets complete

### Completed This Week
- [ ] Ticket X.Y.Z - [Name] ✅
- [ ] Ticket A.B.C - [Name] ✅

### In Progress
- [ ] Ticket M.N.O - [Name] (50% complete)

### Blockers
- None | Description of blocker

### Next Week Plan
- Start Ticket P.Q.R
- Complete Phase N
- Begin Phase N+1

### Metrics
- Tests passing: X/Y (Z%)
- Code coverage: X%
- Performance: [metric] = [value]

### Risks
- None | Description of risk
```

---

## 🎨 User Experience Flow

### Creator Journey

```
1. Creator connects Patreon
   └→ OAuth redirect → Authorize → Vault created
   
2. Creator configures vault
   └→ Add assets → Set tiers → Configure disclosure policy
   
3. Creator shares vault
   └→ Share URL with supporters → Auto-unlock based on tier
   
4. Creator views analytics
   └→ Dashboard: patron stats, earnings, access logs
```

### Patron Journey

```
1. Patron discovers vault
   └→ Creator shares URL → Sees "Unlock with Patreon" button
   
2. Patron unlocks
   └→ Click unlock → Patreon OAuth → Access granted
   
3. Patron browses content
   └→ View tier-appropriate assets → See provenance insights
   
4. Patron upgrades tier
   └→ Webhook updates access → More evidence visible
```

### Machine Verifier Journey

```
1. Verifier requests evidence
   └→ GET /api/v1/evidence/:hash → Receives public bundle
   
2. Verifier sees X.402 offer
   └→ HTTP 402 response → Offer for forensic bundle
   
3. Verifier pays USDC
   └→ Payment on Base → Transaction confirmed
   
4. Verifier receives forensic bundle
   └→ Full TrustRecord → Complete evidence access
```

---

## 📊 Evidence Bundle Matrix

| User Type | Access Method | Bundle Type | What They See |
|-----------|---------------|-------------|---------------|
| **Anonymous** | Public | `public` | Hash, timestamp, PoU summary |
| **Tier 1 Patron** | Patreon | `supporter-lite` | + Duplicate count, flags, trust score |
| **Tier 2 Patron** | Patreon | `supporter-pro` | + Duplicate matches, partial EXIF |
| **Tier 3 Patron** | Patreon | `supporter-master` | + Full provenance, C2PA, risk analysis |
| **Paid Verifier** | X.402 | `forensic` | + Full TrustRecord, full EXIF, device data |

---

## 🚀 Quick Command Reference

### Development

```bash
# Start development cluster
ove start

# Run migrations
cd apps/server-cloud
npm run migrate

# Run backend
cd apps/server-cloud && npm run dev

# Run frontend
cd apps/put-web && npm run dev

# Run tests
pnpm test

# Run specific phase tests
cd packages/ove-vault-manager && npm test
```

### Database

```bash
# Apply migration
psql $DATABASE_URL -f packages/ove-storage/src/migrations/006-vault-dids.sql

# Check tables
psql $DATABASE_URL -c "\dt"

# Query vaults
psql $DATABASE_URL -c "SELECT * FROM vaults;"
```

### Testing

```bash
# Unit tests
pnpm test

# Integration tests
pnpm test:integration

# E2E tests
cd apps/server-cloud && npm run test:e2e

# Performance tests
cd apps/server-cloud && npm run test:perf
```

---

## 🎯 Success Criteria Summary

### Phase 1 Success
- ✅ Vault DID created in <3 seconds
- ✅ Storage paths working
- ✅ Access control infrastructure ready

### Phase 2 Success
- ✅ OAuth tokens stored encrypted
- ✅ Webhooks processed in <1 second
- ✅ Vault auto-created on Patreon connect

### Phase 3 Success
- ✅ isPatronOf() <50ms (cached)
- ✅ Assets mapped to vaults
- ✅ API endpoints functional

### Phase 4 Success
- ✅ Bundles generated in <1 second
- ✅ Policies configurable
- ✅ Evidence API working

### Phase 5 Success
- ✅ OAuth flow smooth (<5 seconds)
- ✅ Dashboard functional
- ✅ Evidence viewer beautiful

### Phase 6 Success
- ✅ X.402 payment working
- ✅ Forensic access unlocked
- ✅ E2E tests passing
- ✅ Production ready

---

## 📝 Next Steps

### To Start EPIC 2 Implementation:

1. **Read** [EPIC_2_QUICK_REFERENCE.md](./EPIC_2_QUICK_REFERENCE.md)
2. **Open** [EPIC_2_PHASE_1_VAULT_FOUNDATION.md](./EPIC_2_PHASE_1_VAULT_FOUNDATION.md)
3. **Create** Jira/Linear tickets from Phase 1
4. **Assign** developers to tickets
5. **Start** Ticket 13.1 (Vault DID Creation)

### Parallel Work While Phase 1 Runs:

- Complete EPIC 3 (X.402 + USDC) - unblocks Phase 6
- Complete EPIC 11 Dashboard - quick win (90% done)
- Polish EPIC 5 C2PA - production hardening (75% done)

---

**🎉 You have everything you need to start building!**

**Questions?** Check the [full implementation plan](./EPIC_2_IMPLEMENTATION_PLAN.md) or individual phase documents.


