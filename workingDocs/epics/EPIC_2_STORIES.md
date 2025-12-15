# EPIC 2: Patreon-Gated Vaults

**Goal**: Allow creators to host a private vault where paying Patreon supporters can access verified content **and tier-based provenance evidence**, creating the first human + machine provenance economy.

**Status**: 🆕 New Epic

**Dependencies**: EPIC 1, EPIC 6 (Creator Identity & VPC - for Patreon VPC issuance), EPIC 13 (Producer Vaults), EPIC 3/14 (X.402 Evidence Disclosure)

**Strategic Value**: Unifies human access (Patreon) and machine access (X.402) under a single vault access policy, enabling creators to monetize both content and provenance insights.

---

## 🔍 Story Group A: Patreon OAuth Integration
**Target Location**: `apps/server-cloud/src/services/patreon/`

### Story 2.1 — Patreon OAuth Login
*   **As a creator**, I want to log in with my Patreon account.
*   **Acceptance Criteria**:
    *   OAuth flow with Patreon
    *   Access token stored securely
    *   Refresh token handling
    *   **Code Location**: `apps/server-cloud/src/services/patreon/oauth.ts`

### Story 2.2 — Patreon Campaign + Tier Fetch
*   **As a system**, I want to fetch creator's Patreon campaign and tiers.
*   **Acceptance Criteria**:
    *   API call to Patreon for campaign data
    *   Tier information cached
    *   Tier names and benefits extracted
    *   Extract campaign data from Logto PostRegister webhook as initial cache seed
    *   Store campaign images (cover photos, avatars) with multiple sizes
    *   **Code Location**: `apps/server-cloud/src/services/patreon/campaign.ts`

### Story 2.16 — Logto PostRegister Webhook with Patreon Identity Extraction
*   **As a system**, I want to extract Patreon identity data from Logto PostRegister webhook events.
*   **Acceptance Criteria**:
    *   Handle Logto PostRegister webhook events
    *   Extract Patreon identity from `user.identities.patreon` in webhook payload
    *   Store Patreon user ID, campaign ID, email, and account status
    *   Extract social connections (YouTube, Instagram, Google) for trust signals
    *   Extract reward/tier structure from webhook payload
    *   Auto-link Patreon identity to creator DID on registration
    *   Trigger VPC issuance via EPIC 6 if Patreon identity valid (email verified, not suspended)
    *   **Code Location**: `apps/server-cloud/src/routes/logto-webhook.ts` or `apps/server-cloud/src/services/patreon/webhook-extractor.ts`
    *   **Integration**: Works with EPIC 6 (Creator Identity & VPC) for automatic identity verification

### Story 2.3 — Webhook Handler (Pledge Create/Update/Delete)
*   **As a system**, I want to receive Patreon webhook events.
*   **Acceptance Criteria**:
    *   Webhook endpoint: `POST /api/patreon/webhook`
    *   Signature verification
    *   Handle `pledge:create`, `pledge:update`, `pledge:delete`
    *   Update access permissions in real-time
    *   **Code Location**: `apps/server-cloud/src/routes/patreon-webhook.ts`

---

## 🔍 Story Group B: Vault Access Control
**Target Location**: `apps/server-cloud/src/services/vault/`

### Story 2.4 — Vault Access Rules: isPatronOf(creator, tier)
*   **As a system**, I want to check if a user is a patron of a creator.
*   **Acceptance Criteria**:
    *   Function: `isPatronOf(patronDid, creatorDid, tier?)`
    *   Checks Patreon API for active pledge
    *   Validates tier level if specified
    *   Caches results for performance
    *   **Code Location**: `apps/server-cloud/src/services/vault/access-control.ts`

### Story 2.5 — Per-Creator Private Vault
*   **As a creator**, I want a private vault for my Patreon supporters.
*   **Acceptance Criteria**:
    *   Vault created automatically on Patreon connection (via webhook or OAuth)
    *   Vault DID linked to creator DID
    *   Access restricted to patrons only
    *   Pre-populate vault metadata with Patreon campaign info from webhook
    *   Link vault to Patreon campaign ID for access control
    *   **Code Location**: `apps/server-cloud/src/services/vault/patreon-vault.ts`

### Story 2.6 — Asset Mapping to Vault
*   **As a creator**, I want to add assets to my Patreon vault.
*   **Acceptance Criteria**:
    *   UI to select assets from uploads
    *   Map asset hash to vault
    *   Set tier requirements for content access (optional)
    *   Set tier requirements for evidence access (optional)
    *   **Code Location**: `apps/server-cloud/src/services/vault/asset-mapper.ts`

---

## 🔍 Story Group C: Frontend Integration
**Target Location**: `apps/put-web/src/components/vault/`

### Story 2.7 — "Unlock with Patreon" Front-End
*   **As a patron**, I want to unlock content with my Patreon account.
*   **Acceptance Criteria**:
    *   "Unlock with Patreon" button
    *   OAuth redirect flow
    *   Access granted after verification
    *   Content unlocked UI
    *   **Code Location**: `apps/put-web/src/components/vault/PatreonUnlock.tsx`

### Story 2.8 — Patreon Vault Dashboard
*   **As a creator**, I want to manage my Patreon vault.
*   **Acceptance Criteria**:
    *   View all assets in vault
    *   See patron count per tier
    *   Manage content access rules
    *   Manage evidence disclosure policies
    *   View earnings
    *   **Code Location**: `apps/put-web/src/pages/PatreonVaultPage.tsx`

---

## 🔍 Story Group D: Evidence Disclosure & Provenance Access
**Target Location**: `apps/server-cloud/src/services/vault/evidence/`

### Story 2.9 — Evidence Bundle System
*   **As a system**, I want to organize evidence into tier-based bundles.
*   **Acceptance Criteria**:
    *   Evidence bundle types: `public`, `supporter-lite`, `supporter-pro`, `supporter-master`, `forensic`
    *   Bundle content mapping defined
    *   Bundle access gated by Patreon tier or X.402
    *   **Code Location**: `apps/server-cloud/src/services/vault/evidence/bundles.ts`

### Story 2.10 — Patreon-Tier Evidence Disclosure
*   **As a creator**, I want to choose which evidence is visible to which Patreon tier.
*   **Acceptance Criteria**:
    *   Disclosure Policy Editor UI
    *   Map Patreon tiers to evidence bundles
    *   Per-asset or per-vault evidence policies
    *   Evidence includes: EXIF timeline, duplicate count/list, identity proof summary, C2PA manifest summary, risk flags
    *   **Code Location**: `apps/server-cloud/src/services/vault/evidence/disclosure-policy.ts`

### Story 2.11 — Tier-Based Provenance Viewer
*   **As a patron**, I want to see provenance insights based on my tier level.
*   **Acceptance Criteria**:
    *   Provenance viewer component
    *   Shows tier-appropriate evidence bundle
    *   Displays authenticity breakdown
    *   Explains provenance at appropriate detail level
    *   **Code Location**: `apps/put-web/src/components/vault/ProvenanceViewer.tsx`

### Story 2.12 — Unified Vault Evidence Access Rules
*   **As a creator**, I want a "Disclosure Policy Editor" to map Patreon tiers to content and evidence visibility.
*   **Acceptance Criteria**:
    *   UI to configure tier → evidence bundle mapping
    *   Separate controls for content, evidence, downloads, commentary
    *   Preview what each tier sees
    *   **Code Location**: `apps/put-web/src/components/vault/DisclosurePolicyEditor.tsx`

### Story 2.13 — Evidence Access Control Integration
*   **As a system**, I want to check evidence access using the same vault access rules.
*   **Acceptance Criteria**:
    *   Function: `canAccessEvidence(patronDid, creatorDid, assetHash, evidenceType)`
    *   Integrates with `isPatronOf()` for tier validation
    *   Returns appropriate evidence bundle based on tier
    *   Caches evidence access decisions
    *   **Code Location**: `apps/server-cloud/src/services/vault/access-control.ts`

---

## 🔍 Story Group E: Integration with EPIC 13 & EPIC 3/14
**Target Location**: `packages/ove-vault-manager/`

### Story 2.14 — Vault Infrastructure Dependency
*   **As a system**, I need vault infrastructure from EPIC 13.
*   **Acceptance Criteria**:
    *   Vault DID creation (from EPIC 13)
    *   Vault storage layout (from EPIC 13)
    *   Persona-based access (from EPIC 13)
    *   **Code Location**: Depends on `packages/ove-vault-manager/`

### Story 2.15 — X.402 Evidence Disclosure Integration
*   **As a system**, I need to integrate X.402 evidence disclosure with Patreon vault access.
*   **Acceptance Criteria**:
    *   Unified evidence access policy for both human (Patreon) and machine (X.402) access
    *   Evidence bundles accessible via X.402 API endpoints
    *   Machine verifiers can purchase forensic-level evidence access
    *   Same evidence bucket structure supports both access models
    *   **Code Location**: `apps/server-cloud/src/services/vault/evidence/x402-integration.ts`

### Story 2.17 — Integration with EPIC 6 (Patreon VPC Issuance)
*   **As a system**, I want Patreon identity from webhook to trigger Verified Person Credential issuance.
*   **Acceptance Criteria**:
    *   When Patreon identity extracted from PostRegister webhook, validate account status
    *   If email verified and account active, trigger VPC issuance via EPIC 6
    *   Include Patreon user ID, campaign ID, and social connections in VPC evidence
    *   Patreon VPC provides +8 trust points (Tier 1 verification)
    *   Additional trust boosts for social connections (+3) and active campaign (+2)
    *   **Code Location**: Integration between `apps/server-cloud/src/services/patreon/` and `apps/server-cloud/src/services/identity/providers/patreon.ts`
    *   **Dependencies**: EPIC 6 (Creator Identity & VPC)

---

## 📝 Notes

### Strategic Context

**🔥 Key Insight**: Patreon Vaults control both *human access* to content AND *human access* to evidence. X.402 controls *machine/verifier access* to evidence. Together, this creates the **first human + machine provenance economy**.

**Unified Access Model**: Both Patreon (human gating) and X.402 (machine gating) map onto the same evidence bucket structure under the vault, enabling creators to monetize provenance at multiple levels.

### Platform & Dependencies

- **Platform-Specific**: Patreon integration is OriginVault-specific, not in OVE core
- **Vault Dependency**: Requires EPIC 13 (Producer Vaults) to be completed first
- **Evidence Dependency**: Requires EPIC 3/14 (X.402 Evidence Disclosure) for machine access layer
- **Identity Dependency**: Integrates with EPIC 6 (Creator Identity & VPC) - Patreon identity from webhook automatically issues VPC for verified creators
- **Access Model**: Tier-based access control for both content and evidence (different tiers see different content AND different provenance detail)
- **Webhook Integration**: Logto PostRegister webhook provides rich Patreon identity data including campaign info, social connections, and account status - used for both vault access control and identity verification

### Unified Access Layers

The vault implements a three-tier access model:

#### **Tier 1 — Public Verification (Free)**
- **Exposed to**: Anyone via `/verify/<hash>`
- **Shows**: PoU summary, public ERR flags, basic lineage count

#### **Tier 2 — Patreon Supporter Access (Human Gating)**
- **Exposed to**: Patrons matching required tiers
- **Allows**: 
  - Access to partial evidence
  - Access to more duplicates
  - Access to creator commentary
  - Access to version history (C2PA diff)
  - Access to partial EXIF and timeline
- **Value**: Tier-based evidence disclosure for humans — authenticity becomes a perk

#### **Tier 3 — X.402 Paid Verifier Access (Machine Gating)**
- **Exposed to**: AI systems, platforms, newsrooms, forensic tools, third-party verifiers
- **Allows**:
  - Full duplicate timeline
  - Full trustRecord (decrypted)
  - C2PA manifest & ingredients
  - Device metadata, risk flags
  - Merkle proofs
  - Verification receipts
  - Creator identity summary
- **Value**: Forensic-level evidence for machine verification

### Evidence Bundle Structure

Evidence is organized into bundles that map to access tiers:

| Bundle             | Includes                                           | Gated By       |
| ------------------ | -------------------------------------------------- | -------------- |
| `public`           | PoU summary, hash, timestamp                       | free           |
| `supporter-lite`   | duplicate count, flags summary                     | Patreon Tier 1 |
| `supporter-pro`    | partial duplicate list, partial EXIF               | Patreon Tier 2 |
| `supporter-master` | full provenance summary, C2PA summary, trust score | Patreon Tier 3 |
| `forensic`         | full evidence (trustRecord)                        | X.402 only     |

### Vault Storage Layout

```
vault/
  content/
  evidence/
    public/
    patreon-tier-1/
    patreon-tier-2/
    patreon-tier-3/
    premium/
    x402/
```

### Business Value

- **For Creators**: 
  - Tier-based trust economy
  - Premium evidence disclosure model
  - Way to sell provenance itself
  - Deeper engagement with supporters through authenticity insights

- **For OriginVault**:
  - Unified gating system (human + machine)
  - Clean UX
  - Revenue model tied directly to creator demand
  - First platform where paying supporters receive deeper authenticity & provenance insights

### OKR Alignment

**OKR 3 — Enable Gated Creator Experiences via Patreon**
- **KR3.6**: Patreon-gated evidence bundles delivered (Target: 50–100 assets)
- **Business Meaning**: OriginVault becomes the only creator platform where paying supporters receive deeper authenticity & provenance insights.

**OKR 4 — Verification Economy (X.402)**
- **KR4.6**: Unified vault evidence policy controls both human and machine disclosure (Target: 100% parity)

### Integration with EPIC 6 (Creator Identity & VPC)

**Patreon Identity as Verified Person Credential**:
- Patreon identity extracted from Logto PostRegister webhook automatically triggers VPC issuance
- Email-verified Patreon accounts count as Tier 1 verification (+8 trust points)
- Social connections (YouTube, Instagram, Google) provide additional trust signals (+3 points)
- Active Patreon campaigns indicate creator status (+2 points)
- Total potential trust boost: +13 points for verified Patreon creators with social connections

**Data Flow**:
1. User registers via Logto with Patreon identity
2. PostRegister webhook received with `user.identities.patreon` data
3. Patreon identity extracted and validated (email verified, account active)
4. VPC issued automatically via EPIC 6 integration
5. Patreon campaign data stored for vault access control
6. Social connections stored as additional trust signals
7. Vault created and linked to Patreon campaign ID







