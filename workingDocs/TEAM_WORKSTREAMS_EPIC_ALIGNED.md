# 🌐 **ORIGINVAULT — TEAM, ADVISORS & 2026 WORKSTREAM OVERVIEW**
## *Epic-Aligned Execution Plan*

---

## 📋 **Summary (TL;DR)**

* **Team:** Luke (engineering & infra), Selva (product & operations), Caitlin (messaging & editorial).

* **Advisors:**
  * A1 (Identity & infra – Ankur): DIDs, cheqd, x402 correctness.
  * A2 (Content & creator product – Makki): C2PA, provenance semantics, creator UX & value.
  * A3 (Governance & interoperability – Heather): personas, trust frameworks, FPP alignment.
  * A4 (Pricing & economics – TBD): marketplace pricing, verification economics, vault tiers.
  * A5 (Platform expansion – led by Selva, supported by advisors as needed).

* **What's built:** EPIC 0 (cluster) and EPIC 1 (PUT core) are complete; EPIC 11 (enhanced risk engine) is ~85–90% complete.

* **What's next in 2026:**
  * EPIC 2 — Patreon-gated vaults + evidence disclosure.
  * EPIC 6 — Creator identity & personas (VPCs).
  * EPIC 3 — X.402 verification marketplace (blocked on pricing).
  * EPIC 5 — C2PA signing (hardening + productization).

* **Single critical gap:** Pricing & Verification Economics (B4) is unowned; until that's set, **EPIC 3 (x402 marketplace)** and **EPIC 2 Phase 6 (paid forensic evidence)** can't fully launch.

---

# 👥 **THE CORE TEAM**

### **1. Engineering & Architecture — Luke (Founder / CTO / CEO)**

**Owns:**
- OVE engine architecture
- PUT backend + frontend
- Identity, VCs, DID systems
- C2PA read/write pipeline
- X.402 + verification marketplace
- Vault model + access control
- Risk engine (ERR)
- DevOps & infra (cluster, Deno, MinIO, Postgres, cheqd-studio)

**Focus 2026:**
Ship PUT, vaults, duplicate lineage, paid verification, C2PA signing.

---

### **2. Product & Operations — Selva (Head of Product & Operations)**

**Owns:**
- Creator onboarding flows
- Narrative, positioning, messaging strategy
- UX priority decisions
- Creator outreach + interviews
- Partnership outreach
- Pricing ownership (coordination)
- Coordination between engineering and creators

**Focus 2026:**
Creator trust graph, Patreon vaults, platform partnership discussions.

---

### **3. Content Strategy & Editorial — Caitlin (Messaging + Editorial Partner)**

**Owns:**
- Messaging audit
- Editorial playbook & tone of voice
- UX microcopy (upload, verification, vaults)
- Explanation layers (risk flags, PoU, identity, proof flows)
- Creator-facing and platform-facing content clarity

**Focus 2026:**
Turn complex trust architecture into narrative clarity that creators and platforms understand instantly.

---

# 👤 **THE ADVISORY BOARD (5 DOMAINS)**

We collapsed advisory responsibilities into **five lanes**, so each advisor knows exactly where they contribute.

---

### **A1 — Identity & Infrastructure Standards**

**Advisor:** *Ankur*

**Focus:** DID architecture, cheqd, DLR anchoring, x402 correctness, ledger-side trust, architecture reliability.

**Relevant Epics:** EPIC 0, EPIC 1, EPIC 3, EPIC 6, EPIC 13

---

### **A2 — Content Authenticity & Creator Product Strategy**

**Advisor:** *Makki*

**Focus:** C2PA, provenance semantics, vault value, creator-facing product strategy, verification marketplace value.

**Relevant Epics:** EPIC 1, EPIC 2, EPIC 5, EPIC 11

---

### **A3 — Governance, Personas & Interoperability**

**Advisor:** *Heather*

**Focus:** FPP alignment, persona architecture, trust frameworks, revocation, rights/governance structure, CAWG mappings.

**Relevant Epics:** EPIC 2, EPIC 6, EPIC 13

---

### **A4 — Pricing & Verification Economics**

**Advisor:** *(To Assign)*

**Focus:** Marketplace pricing, CHEQ → Stripe economics, creator earnings model, vault-tier pricing.

**Relevant Epics:** EPIC 2, EPIC 3

**NOTE:** This is the *only* critical blocker for the X.402 marketplace (EPIC 3) and vault evidence monetization (EPIC 2 Phase 6). T6 cannot progress fully without this domain clarified.

---

### **A5 — Platform Expansion & Ecosystem**

**Advisor(s):** advisors as needed

**Owner:** *Selva*

**Focus:** Platform integrations, SDK pitch, partner pilots, external verification API stories.

**Relevant Epics:** All (platform-facing)

---

# 🏗 **2026 WORKSTREAMS (TECH + BUSINESS) — EPIC MAPPING**

Here is the full set of parallel workstreams (T = Technical, B = Business), mapped to specific epics with clear ownership.

---

## 🟦 **TECHNICAL WORKSTREAMS**

### **T1 — OVE Core Engine**

**Owner:** Luke  
**Advisor Lanes:** A1, A3  
**Status:** ✅ Active (Core Complete, Enhancements Ongoing)

**Epic Mapping:**
- ✅ **EPIC 0** (Complete): Docker stack, storage, database, auth, reverse proxy, core packages
- ✅ **EPIC 1** (Complete): Upload, hashing, EXIF, C2PA read, risk flags, PoU VC, TrustRecord, verification
- 🟢 **EPIC 11** (86% Complete): ERR v2 - Enhanced risk engine with multi-signal analysis

**Scope:**
- Hashing, EXIF, PoU, TrustRecord, ingestion pipeline
- DLR anchoring, ERR v1/v2, multi-tenant infra
- Risk analyzers (device, history, endorsement, deepfake, duplicate detection)

**2026 Focus:**
- Complete EPIC 11 (risk dashboard visualization)
- Performance optimization
- Multi-tenant scaling

---

### **T2 — PUT Backend (Deno)**

**Owner:** Luke  
**Advisor Lanes:** A1, A3  
**Status:** ✅ Active (Core Complete, Extensions Planned)

**Epic Mapping:**
- ✅ **EPIC 1** (Complete): Upload API, verification API, Logto auth
- 📋 **EPIC 2** (Planned): Patreon OAuth backend, vault access middleware, evidence bundles API
- 🆕 **EPIC 6** (New): Identity verification APIs, VPC issuance endpoints

**Scope:**
- Upload API, verification API, Logto auth
- Patreon OAuth backend, vault access middleware
- Identity verification endpoints, VPC issuance

**2026 Focus:**
- EPIC 2 Phase 1-4 (vault foundation → evidence bundles)
- EPIC 6 (identity verification flow)
- API performance & rate limiting

---

### **T3 — PUT Frontend (React/Vite)**

**Owner:** Luke (engineering) + Selva (product)  
**Advisor Lane:** A2  
**Status:** ✅ Active (Core Complete, Extensions Planned)

**Epic Mapping:**
- ✅ **EPIC 1** (Complete): Upload UI, verification UI, risk flag UI
- 📋 **EPIC 2** (Planned): Vault dashboard, Patreon unlock UI, provenance viewer, disclosure policy editor
- 🆕 **EPIC 6** (New): Identity verification UI, persona selection UI
- 🟢 **EPIC 11** (90% Complete): Risk dashboard visualization

**Scope:**
- Upload UI, verification UI, risk flag UI
- Vault public/private UI, Patreon unlock flows
- Identity verification flows, persona management
- Risk dashboard with device details

**2026 Focus:**
- EPIC 2 Phase 5 (frontend UX)
- EPIC 6 (identity UI)
- Complete EPIC 11 (risk dashboard polish)

---

### **T4 — Identity & Personas (FPP-Aligned)**

**Owner:** Luke  
**Advisor Lane:** A3  
**Status:** 🆕 Planned

**Epic Mapping:**
- 🆕 **EPIC 6** (New): Creator Identity & Verified Person Credential
  - Identity provider integration (Stripe, Trinsic, Human Passport, Patreon)
  - VPC issuance and publishing
  - Identity risk integration
  - Persona switching (v0)
- 🟡 **EPIC 13** (30% Complete): Producer Vaults - persona-based access (will be completed in EPIC 2 Phase 1)

**Scope:**
- Persona DID creation, persona switching
- Persona-linked vaults and uploads
- VPC issuance and verification
- Multi-provider identity verification

**2026 Focus:**
- EPIC 6 (full implementation)
- EPIC 13 completion (via EPIC 2 Phase 1)

---

### **T5 — Creator Vaults (Patreon Gating + Evidence Disclosure)**

**Owner:** Luke  
**Advisor Lanes:** A2, A3  
**Status:** 📋 Planned (Fully Documented)

**Epic Mapping:**
- 📋 **EPIC 2** (Planned - Fully Documented): Patreon-Gated Vaults
  - Phase 1: Vault Foundation (EPIC 13 completion)
  - Phase 2: Patreon Integration
  - Phase 3: Access Control & Tiers
  - Phase 4: Evidence Bundles & Disclosure
  - Phase 5: Frontend & UX
  - Phase 6: X.402 Integration
- 🟡 **EPIC 13** (30% Complete): Producer Vaults infrastructure (will be 100% complete after EPIC 2 Phase 1)

**Scope:**
- Vault object model, tier-based access
- Patreon ↔ vault mapping
- Patreon-gated evidence bundles (5 tiers: public → forensic)
- Disclosure policy system

**2026 Focus:**
- EPIC 2 Phases 1-5 (full vault system)
- EPIC 2 Phase 6 (X.402 integration) - depends on EPIC 3

---

### **T6 — Verification Marketplace (X.402 Payments)**

**Owner:** Luke  
**Advisor Lanes:** A1 + A4  
**Status:** ⚠️ Blocked (needs pricing ownership)

**Epic Mapping:**
- 🆕 **EPIC 3** (New): X.402 + USDC Payment
  - X.402 offer generation
  - USDC payment via Base testnet
  - Payment receipt → unlock logic
  - Verifier-facing endpoints
  - Frontend payment UI
- 📋 **EPIC 2 Phase 6** (Planned): X.402 evidence integration into vaults

**Scope:**
- X.402 offer, payment detection
- Dossier builder, paid duplicate timeline
- Encrypted evidence disclosure
- Forensic bundle access via payment

**2026 Focus:**
- EPIC 3 (full implementation)
- EPIC 2 Phase 6 (vault integration)
- **BLOCKER:** B4 (Pricing & Verification Economics) must be assigned

---

### **T7 — C2PA Signing (TEE + SSL.com)**

**Owner:** Luke  
**Advisor Lanes:** A1, A2  
**Status:** 🟢 In Progress (Dev-Complete, Hardening Later)

**Epic Mapping:**
- 🟢 **EPIC 5** (In Progress - ~75%): C2PA Signing (Write)
  - Manifest builder service
  - Asset hash linking
  - Manifest signing (local + SSL.com)
  - Embed manifest in asset
  - Anchor to Cheqd

**Scope:**
- Manifest builder, test cert integration
- TEE-like signer, reupload verification
- SSL.com certificate integration (deferred)
- Cheqd anchoring

**2026 Focus:**
- EPIC 5 (complete implementation)
- SSL.com integration (if prioritized)

---

## 🟩 **BUSINESS WORKSTREAMS**

### **B1 — Product Narrative & Positioning**

**Owner:** Selva  
**Contributor:** Caitlin  
**Advisor Lanes:** A2, A5  
**Status:** ✅ Active

**Epic Mapping:**
- All epics (narrative spans entire product)
- **EPIC 1:** PUT value proposition
- **EPIC 2:** Vault monetization story
- **EPIC 3:** Verification marketplace narrative
- **EPIC 6:** Identity trust story

**Scope:**
- Messaging, POV, creator story
- Verification marketplace narrative
- Platform partnership narrative

**2026 Focus:**
- Refine vault value proposition
- Verification marketplace positioning
- Platform SDK story

---

### **B2 — UX & Content Design**

**Owner:** Selva  
**Contributor:** Caitlin  
**Advisor Lane:** A2  
**Status:** 📋 Planned

**Epic Mapping:**
- **EPIC 1:** Upload/verification UX copy
- **EPIC 2:** Vault language, tier explanations
- **EPIC 6:** Identity verification flows
- **EPIC 11:** Risk flag explanations

**Scope:**
- All UX copy, creator onboarding language
- Vaults language, verification transparency
- Risk flag remediation guidance
- Identity verification clarity

**2026 Focus:**
- EPIC 2 Phase 5 (vault UX copy)
- EPIC 6 (identity flow clarity)
- EPIC 11 (risk dashboard explanations)

---

### **B3 — Creator Recruitment (Photographers)**

**Owner:** Selva  
**Support:** Luke  
**Advisor Lane:** A2  
**Status:** ✅ Active

**Epic Mapping:**
- **EPIC 1:** First cohort onboarding
- **EPIC 6:** Verified-person workflows
- **EPIC 2:** Patreon vault early adopters

**Scope:**
- Outreach, demos, first cohort
- Verified-person workflows
- Patreon vault beta users

**2026 Focus:**
- Recruit 10-20 photographers for EPIC 1/6
- Identify 5-10 creators for EPIC 2 beta
- Gather feedback for EPIC 2 Phase 5

---

### **B4 — Pricing & Verification Economics**

**Owner:** ⚠️ **UNASSIGNED**  
**Advisor Lane:** A4  
**Status:** ⚠️ **REQUIRED ASAP**

**NOTE:** This is the *only* critical blocker for the X.402 marketplace (EPIC 3) and vault evidence monetization (EPIC 2 Phase 6).

**Epic Mapping:**
- **EPIC 2:** Vault tier pricing, evidence bundle pricing
- **EPIC 3:** X.402 offer pricing, verification marketplace economics
- **EPIC 2 Phase 6:** Forensic bundle pricing

**Scope:**
- Vault pricing, verification pricing
- Verification revenue split
- CHEQ → Stripe economics
- Creator earnings model

**2026 Focus:**
- **CRITICAL:** Must be assigned before EPIC 3 can proceed
- Define X.402 pricing model
- Define vault tier pricing
- Creator revenue share model

---

### **B5 — Platform Partnerships**

**Owner:** Selva  
**Advisor Lane(s):** A5 (with A1 + A2 review)  
**Status:** 📋 Planned

**Epic Mapping:**
- **EPIC 1:** Verification API for platforms
- **EPIC 2:** Vault SDK story
- **EPIC 3:** X.402 integration for platforms
- **All:** Platform-facing SDK

**Scope:**
- SDK story, verification API for platforms
- Partnership funnel
- Platform integration pilots

**2026 Focus:**
- Define SDK value proposition
- Identify 2-3 platform pilot partners
- Prepare verification API documentation

---

### **B6 — Governance & Standards Alignment**

**Owner:** Heather  
**Advisor Lane:** A3  
**Support:** Luke + Selva  
**Status:** 🔄 Ongoing

**Epic Mapping:**
- **EPIC 2:** Vault governance, access control policies
- **EPIC 6:** Persona governance, VPC standards
- **EPIC 13:** Vault portability, sovereignty
- **All:** FPP alignment, CAWG mappings

**Scope:**
- Governance, revocation model
- Trust frameworks, multi-persona alignment
- Standards compliance (FPP, CAWG, W3C)

**2026 Focus:**
- EPIC 2 governance model
- EPIC 6 persona standards
- FPP alignment documentation

---

# 🔎 **AT A GLANCE: OWNER + ADVISOR + EPIC MAPPING**

| Workstream | Owner | Key Advisor Lanes | Epic Mapping | Status |
|------------|-------|-------------------|--------------|--------|
| **T1 – OVE Core** | Luke | A1, A3 | EPIC 0 ✅, EPIC 1 ✅, EPIC 11 🟢 86% | ✅ Active |
| **T2 – PUT Backend** | Luke | A1, A3 | EPIC 1 ✅, EPIC 2 📋, EPIC 6 🆕 | ✅ Active |
| **T3 – PUT Frontend** | Luke + Selva | A2 | EPIC 1 ✅, EPIC 2 📋, EPIC 6 🆕, EPIC 11 🟢 90% | ✅ Active |
| **T4 – Personas** | Luke | A3 | EPIC 6 🆕, EPIC 13 🟡 30% | 🆕 Planned |
| **T5 – Vaults** | Luke | A2, A3 | EPIC 2 📋 (fully planned), EPIC 13 🟡 30% | 📋 Planned |
| **T6 – x402 Marketplace** | Luke | A1, A4 | EPIC 3 🆕, EPIC 2 Phase 6 📋 | ⚠️ Blocked (B4) |
| **T7 – C2PA Signing** | Luke | A1, A2 | EPIC 5 🟢 ~75% | 🟢 In Progress |
| **B1 – Narrative** | Selva | A2, A5 | All epics | ✅ Active |
| **B2 – UX Content** | Selva + Caitlin | A2 | EPIC 1, EPIC 2, EPIC 6, EPIC 11 | 📋 Planned |
| **B3 – Creator Recruitment** | Selva | A2 | EPIC 1, EPIC 6, EPIC 2 | ✅ Active |
| **B4 – Pricing** | ⚠️ **Open** | A4 | EPIC 2, EPIC 3 | ⚠️ **REQUIRED** |
| **B5 – Partnerships** | Selva | A5 | All epics | 📋 Planned |
| **B6 – Governance** | Heather | A3 | EPIC 2, EPIC 6, EPIC 13 | 🔄 Ongoing |

---

# 📊 **EPIC STATUS SUMMARY**

| Epic | Title | Status | Completion | Owner | Blocks |
|------|-------|--------|------------|-------|--------|
| **EPIC 0** | Local Trust Cluster | ✅ Complete | 100% | Luke | None |
| **EPIC 1** | PUT Core | ✅ Complete | 100% | Luke | None |
| **EPIC 2** | Patreon-Gated Vaults | 📋 Planned | 0% (fully documented) | Luke | EPIC 13 (will complete in Phase 1) |
| **EPIC 3** | X.402 + USDC Payment | 🆕 New | 0% | Luke | B4 (pricing) |
| **EPIC 5** | C2PA Signing | 🟢 In Progress | ~75% (dev-complete, hardening later) | Luke | None |
| **EPIC 6** | Creator Identity & VPC | 🆕 New | 0% | Luke | EPIC 0, EPIC 13 |
| **EPIC 11** | Enhanced Risk Engine | 🟢 In Progress | 86% (6/7 stories) | Luke | None |
| **EPIC 13** | Producer Vaults | 🟡 In Progress | 30% | Luke | Will complete in EPIC 2 Phase 1 |

**Note:** Other epics (4, 7, 8, 9, 10, 12) are deferred and not in the 2026 delivery plan.

---

# 🧭 **KEY INSIGHTS FROM EPIC MAPPING**

### ✔ **Foundation is Solid**
- EPIC 0 & EPIC 1 are complete, providing stable base
- EPIC 11 is 86% done, risk engine nearly complete

### ✔ **EPIC 2 is Fully Planned**
- All 6 phases documented with complete implementation specs
- EPIC 13 will be completed as part of EPIC 2 Phase 1
- Ready to execute once resources allocated

### ✔ **Critical Dependencies Identified**
- **EPIC 3** blocked by **B4** (pricing ownership)
- **EPIC 2 Phase 6** depends on **EPIC 3** completion
- **EPIC 6** depends on **EPIC 13** (will be complete via EPIC 2)

### ✔ **Parallel Work Opportunities**
- **EPIC 2** can proceed in parallel with **EPIC 3** (once B4 assigned)
- **EPIC 6** can start after **EPIC 2 Phase 1** (EPIC 13 completion)
- **EPIC 5** can proceed independently (later phase)

### ⚠️ **Only One Critical Gap**
- **B4 (Pricing & Verification Economics)** must be assigned before EPIC 3 can proceed
- This blocks T6 (Verification Marketplace) and EPIC 2 Phase 6

---

# 🎯 **2026 EXECUTION PRIORITY**

### **Q1 2026: Foundation & Vaults**
1. ✅ Complete EPIC 11 (risk dashboard)
2. 📋 Execute EPIC 2 Phases 1-4 (vault foundation → evidence bundles)
3. 🆕 Start EPIC 6 (identity verification)
4. ⚠️ Assign B4 (pricing) to unblock EPIC 3

### **Q2 2026: Marketplace & Identity**
1. 📋 Complete EPIC 2 Phase 5 (frontend)
2. 🆕 Execute EPIC 3 (X.402 marketplace)
3. 🆕 Complete EPIC 6 (identity & personas)
4. 📋 Execute EPIC 2 Phase 6 (X.402 vault integration)

### **Q3-Q4 2026: Polish & Scale**
1. 🆕 Execute EPIC 5 (C2PA signing)
2. 📋 Platform partnerships (B5)
3. 🔄 Governance refinement (B6)
4. 📈 Scale creator base (B3)

---

# 📞 **NEXT STEPS**

1. **Immediate:** Assign B4 (Pricing & Verification Economics) advisor/owner
2. **Q1:** Execute EPIC 2 Phases 1-4 (vault system)
3. **Q1:** Complete EPIC 11 (risk dashboard)
4. **Q1:** Start EPIC 6 (identity verification)
5. **Q2:** Execute EPIC 3 (X.402 marketplace) once B4 assigned

---

**Last Updated:** Q4 2025  
**Status:** Epic-aligned, ready for execution  
**Next Review:** After B4 assignment

