# OpenVerifiable Codebase Domain Classification

**Date:** 2025-12-28  
**Purpose:** Clear separation of OpenVerifiable Engine (OVE) infrastructure from OriginVault business logic

## Overview

This document classifies all packages, apps, and features as either:
- **OVE (OpenVerifiable Engine)**: Generic infrastructure, open standards, developer tools
- **OriginVault**: Creator-specific business logic, monetization, platform integrations

## Classification Principles

### OpenVerifiable (OVE) - Infrastructure

**Criteria:**
- Generic verification engine functionality
- Open standards implementation (C2PA, W3C VC, DID)
- Developer tools and SDKs
- Platform-agnostic infrastructure
- Risk analysis primitives
- Storage abstractions
- **Test**: "Could any platform use this?"

### OriginVault (OV) - Business Logic

**Criteria:**
- Creator-specific workflows
- Vault management (creator vaults, not HashiCorp Vault)
- Payment processing
- Platform integrations (Patreon, Stripe)
- Multi-tenancy and SaaS features
- Creator identity and profiles
- Earnings and monetization
- **Test**: "Is this specific to creators or monetization?"

---

## Package Classification

### OVE Packages (Keep in OVE)

| Package | Purpose | Rationale |
|---------|---------|-----------|
| `@ove/engine-core` | Core ingest/verify/analyze engine | Generic verification functionality |
| `@ove/c2pa` | C2PA reading and writing | Open standard (C2PA) |
| `@ove/risk` | Risk analysis engine | Generic security analysis |
| `@ove/vc` | VC building and signing | Open standard (W3C VC) |
| `@ove/schemas` | Credential schemas | Open standards registry |
| `@ove/storage` | Storage abstractions | Generic storage layer |
| `@ove/vault-config` | HashiCorp Vault config management | Infrastructure (secrets management) |
| `@ove/studio-client` | cheqd Studio API client | Generic DID infrastructure |
| `@ove/cli` | Developer CLI | Developer tool |
| `@ove/test-utils` | Testing utilities | Developer tool |
| `@open-verifiable/mock-registry` | Mock schema registry | Testing/development tool |

### OriginVault Packages (Should be in OriginVault)

| Package | Purpose | Rationale |
|---------|---------|-----------|
| `packages/ov-patreon/` | **DOES NOT EXIST** - Patreon integration | Platform-specific integration |
| `packages/ov-vault-manager/` | **DOES NOT EXIST** - Creator vault management | Creator-specific business logic |
| `packages/ov-payments/` | **DOES NOT EXIST** - Payment processing | Monetization feature |
| `packages/ov-creator-identity/` | **DOES NOT EXIST** - Creator identity workflows | Creator-specific |
| `packages/ov-x402/` | **DOES NOT EXIST** - X.402 payment protocol | Business logic (monetization) |

### Mixed Packages (Split Needed)

| Package | OVE Components | OriginVault Components |
|---------|----------------|------------------------|
| `apps/server-cloud` | Generic API routes (verify, evidence, signing) | Creator-specific routes (patreon, tenants, content) |
| `apps/put-web` | Generic verification UI | Creator-specific UI (vaults, earnings, identity) |

---

## App Classification

### OVE Apps (Keep in OVE)

| App | Purpose | Rationale |
|-----|---------|-----------|
| `apps/studio-node` | DID infrastructure | Generic DID service |
| `apps/put-web` (partial) | Generic verification UI | Public verification explorer |

### OriginVault Apps (Should be in OriginVault)

| App | Purpose | Rationale |
|-----|---------|-----------|
| `apps/originvault-api` | **DOES NOT EXIST** - Creator API | Creator-facing business logic |
| `apps/originvault-web` | **DOES NOT EXIST** - Creator UI | Creator-facing workflows |

### Mixed Apps (Split Needed)

| App | OVE Components | OriginVault Components |
|-----|----------------|------------------------|
| `apps/server-cloud` | Generic verification API | Creator API, Patreon webhooks, tenant management |
| `apps/put-web` | Generic verification pages | Creator dashboard, vault management, earnings |

---

## Epic Classification

### OVE Epics (Infrastructure)

| Epic | Status | Rationale |
|------|--------|-----------|
| **EPIC 0** | ✅ Complete | Local trust cluster (infrastructure) |
| **EPIC 1** | ✅ Complete | Generic verification engine |
| **EPIC 4** | ✅ Complete | Generic risk analysis |
| **EPIC 5** | 🟢 75% | C2PA signing (open standard) |
| **EPIC 8** | 🟡 40% | Public verification explorer (generic) |
| **EPIC 9** | 🟡 60% | Platform SDK + CLI (developer tools) |
| **EPIC 11** | 🟢 86% | Enhanced risk engine (generic) |
| **EPIC 12** | 🟡 40% | Developer ecosystem (developer tools) |

### OriginVault Epics (Business Logic)

| Epic | Status | Rationale |
|------|--------|-----------|
| **EPIC 2** | ❌ 0% | Patreon-Gated Vaults (platform integration) |
| **EPIC 3** | ❌ 0% | X.402 + USDC Payments (monetization) |
| **EPIC 6** | ❌ 0% | Creator Identity & VPC (creator-specific) |
| **EPIC 10** | ❌ 0% | End-to-End Pipeline (creator monetization) |
| **EPIC 13** | 🟡 30% | Producer Vaults (creator-specific) |

### Mixed Epics (Split Needed)

| Epic | OVE Components | OriginVault Components |
|------|----------------|------------------------|
| **EPIC 7** | DID primitives, credential schemas | Creator persona workflows, relationship UI |

---

## Code to Move from OVE → OriginVault

### Services to Move

```
apps/server-cloud/src/services/
├── patreon/                    → OriginVault/packages/ov-patreon/
│   ├── oauth.ts
│   ├── campaign.ts
│   └── index.ts
└── [future payment services]   → OriginVault/packages/ov-payments/
```

### Routes to Move

```
apps/server-cloud/src/routes/
├── patreon-webhook.ts          → OriginVault/apps/originvault-api/routes/
├── tenant-membership.ts        → OriginVault/apps/originvault-api/routes/
├── tenants.ts                  → OriginVault/apps/originvault-api/routes/
└── content.ts                  → OriginVault/apps/originvault-api/routes/ (if creator-specific)
```

### Frontend Components to Move

```
apps/put-web/src/
├── [future vault components]   → OriginVault/apps/originvault-web/components/vault/
├── [future earnings components] → OriginVault/apps/originvault-web/components/earnings/
└── [future identity flows]    → OriginVault/apps/originvault-web/components/identity/
```

---

## Code to Keep in OVE

### Core Infrastructure

- All `packages/ove-*` packages (except future creator-specific ones)
- Generic API routes: `api.ts`, `evidence.ts`, `signing.ts`
- Generic verification UI: `VerifyPage.tsx`, `VerifyInputPage.tsx`
- Storage abstractions
- VC building and signing
- Risk analysis
- C2PA tools

### Developer Tools

- CLI management commands
- SDK core functionality
- Dev cluster setup
- Testing utilities

---

## Recommended Repository Structure

### OpenVerifiable Engine Repository

```
open-verifiable-engine/
├── packages/
│   ├── ove-engine-core/        ✅ Keep
│   ├── ove-c2pa/               ✅ Keep
│   ├── ove-risk/               ✅ Keep
│   ├── ove-vc/                 ✅ Keep
│   ├── ove-schemas/            ✅ Keep
│   ├── ove-storage/            ✅ Keep
│   ├── ove-vault-config/       ✅ Keep (HashiCorp Vault, not creator vaults)
│   ├── ove-studio-client/      ✅ Keep
│   ├── ove-cli/                ✅ Keep
│   └── ove-test-utils/         ✅ Keep
├── apps/
│   ├── server-cloud/           ⚠️ Split (keep generic routes, move creator routes)
│   ├── put-web/                ⚠️ Split (keep verification UI, move creator UI)
│   └── studio-node/            ✅ Keep
└── tools/
    └── dev-cluster/            ✅ Keep
```

### OriginVault Repository (To Be Created)

```
OriginVault/
├── packages/
│   ├── ov-patreon/             ← Move from OVE
│   ├── ov-vault-manager/       ← New (creator vaults)
│   ├── ov-payments/            ← New (X.402, USDC)
│   ├── ov-creator-identity/    ← New (creator identity workflows)
│   └── ov-pipeline/            ← New (creator→AI pipeline)
├── apps/
│   ├── originvault-api/        ← New (creator API)
│   │   ├── routes/
│   │   │   ├── vaults.ts
│   │   │   ├── patreon.ts
│   │   │   ├── payments.ts
│   │   │   └── creators.ts
│   │   └── services/
│   │       ├── vault-service.ts
│   │       ├── patreon-service.ts
│   │       └── payment-service.ts
│   └── originvault-web/        ← New (creator UI)
│       ├── pages/
│       │   ├── Dashboard.tsx
│       │   ├── MyVault.tsx
│       │   ├── Earnings.tsx
│       │   └── PatreonSettings.tsx
│       └── components/
│           ├── VaultManager/
│           └── PaymentFlow/
└── package.json
    dependencies:
      "@ove/engine-core": "^1.0.0"  ← Uses OVE
      "@ove/vc": "^1.0.0"
      "@ove/risk": "^1.0.0"
```

---

## Decision Matrix

| Feature | OVE | OriginVault | Decision |
|---------|-----|-------------|----------|
| Content upload/hash | ✅ | | Generic verification |
| C2PA read/write | ✅ | | Open standard |
| Risk analysis | ✅ | | Generic security |
| VC schemas | ✅ | | Open standards |
| Generic verify API | ✅ | | Developer tool |
| | | | |
| Creator vaults | | ✅ | Business logic |
| Patreon integration | | ✅ | Platform-specific |
| Payment processing | | ✅ | Monetization |
| Creator profiles | | ✅ | User management |
| Earnings dashboard | | ✅ | Business feature |
| Multi-tenancy | | ✅ | SaaS concern |

---

## Migration Priority

### Phase 1: Critical Blockers (Immediate)

1. **EPIC 13**: Create `packages/ove-vault-manager/` OR move to OriginVault
   - **Decision needed**: Is vault manager generic (OVE) or creator-specific (OriginVault)?
   - **Recommendation**: Creator vaults = OriginVault, generic storage = OVE

### Phase 2: Clear Business Logic (High Priority)

2. **EPIC 2**: Move all Patreon code to OriginVault
   - `apps/server-cloud/src/services/patreon/` → `OriginVault/packages/ov-patreon/`
   - `apps/server-cloud/src/routes/patreon-webhook.ts` → `OriginVault/apps/originvault-api/routes/`

3. **EPIC 3**: All X.402/payment code should be in OriginVault
   - Create `OriginVault/packages/ov-x402/`
   - Create `OriginVault/packages/ov-payments/`

### Phase 3: Split Mixed Components (Medium Priority)

4. **apps/server-cloud**: Split generic vs creator routes
   - Keep: `api.ts`, `evidence.ts`, `signing.ts` (generic)
   - Move: `patreon-webhook.ts`, `tenant-membership.ts`, `tenants.ts` (creator-specific)

5. **apps/put-web**: Split generic vs creator UI
   - Keep: `VerifyPage.tsx`, `VerifyInputPage.tsx` (generic)
   - Move: Future vault/earnings/identity pages (creator-specific)

### Phase 4: Schema Decisions (Low Priority)

6. **EPIC 6**: VPC schemas - generic (OVE) or creator-specific (OriginVault)?
   - **Recommendation**: VPC schema = OVE (generic), identity provider integrations = OriginVault

7. **EPIC 7**: VRC/VEC schemas - generic (OVE) or creator-specific (OriginVault)?
   - **Recommendation**: Credential schemas = OVE (generic), creator workflows = OriginVault

---

## Summary

**OpenVerifiable (OVE) - Infrastructure:**
- 8 epics (0, 1, 4, 5, 8, 9, 11, 12)
- Generic verification engine
- Open standards implementation
- Developer tools

**OriginVault (OV) - Business Logic:**
- 5 epics (2, 3, 6, 10, 13)
- Creator-specific workflows
- Platform integrations
- Monetization features

**Key Principle**: If it's generic infrastructure that any platform could use → OVE. If it's creator-specific or monetization → OriginVault.













