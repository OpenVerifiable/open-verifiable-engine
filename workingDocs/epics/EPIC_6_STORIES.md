# EPIC 6: Creator Identity & Verified Person Credential

**Goal**: Let creators verify themselves on their terms using multiple identity providers, enabling trust signals and identity risk clearance.

**Status**: 🆕 New Epic  
**Dependencies**: EPIC 0 (Local Trust Cluster), EPIC 7 (Producer Vaults - for vault publishing)

---

## 🔍 Story Group A: Identity Verification Flow
**Target Package**: `apps/server-cloud/src/services/identity/`

### Story 6.1 — Identity Provider Integration
*   **As a creator**, I want to verify my identity using multiple providers.
*   **Acceptance Criteria**:
    *   Support Stripe Identity verification
    *   Support Trinsic verification
    *   Support Human Passport verification
    *   Support Patreon identity verification (via Logto PostRegister webhook)
    *   Provider selection UI in PUT web
    *   OAuth/API integration for each provider
    *   **Code Location**: `apps/server-cloud/src/services/identity/providers/`

### Story 6.2 — Identity Verification Session Management
*   **As a system**, I want to track verification sessions and results.
*   **Acceptance Criteria**:
    *   Create verification session on provider selection
    *   Store session state (pending, verified, failed)
    *   Handle webhook callbacks from providers
    *   Handle Logto PostRegister webhook for automatic Patreon verification
    *   Store verification evidence (encrypted)
    *   **Code Location**: `apps/server-cloud/src/services/identity/sessions/`

### Story 6.12 — Patreon Identity Extraction from Logto Webhook
*   **As a system**, I want to automatically extract Patreon identity from Logto PostRegister webhook.
*   **Acceptance Criteria**:
    *   Handle Logto PostRegister webhook events
    *   Extract Patreon identity data from `user.identities.patreon`
    *   Validate Patreon account status (email verified, not suspended, not deleted)
    *   Extract social connections (YouTube, Instagram, Google) as additional trust signals
    *   Extract campaign information for creator verification
    *   Auto-issue VPC with Patreon as provider when valid Patreon identity present
    *   **Code Location**: `apps/server-cloud/src/services/identity/providers/patreon.ts`
    *   **Integration**: Works with EPIC 2 (Patreon-Gated Vaults) webhook handler

---

## 🔍 Story Group B: Verified Person Credential (VPC) Issuance
**Target Package**: `packages/ove-vc/src/vpc/`

### Story 6.3 — VPC Schema Definition
*   **As a system**, I want a standard schema for Verified Person Credentials.
*   **Acceptance Criteria**:
    *   Define VPC schema (Zod + JSON-LD)
    *   Include: verified name, provider, verification level, timestamp
    *   Include: provider-specific evidence hash (not full data)
    *   Support multiple verification providers (Stripe, Trinsic, Human Passport, Patreon)
    *   For Patreon: include Patreon user ID, campaign ID, email verified status, account age
    *   For Patreon: include social connection hashes (YouTube, Instagram, Google) as trust signals
    *   **Code Location**: `packages/ove-schemas/src/vpc.ts`

### Story 6.4 — VPC Builder Service
*   **As a system**, I want to construct and sign VPCs.
*   **Acceptance Criteria**:
    *   Build VPC from verification session results
    *   Link to creator DID (subject)
    *   Sign using local cheqd-studio issuer
    *   Store VPC in database
    *   **Code Location**: `packages/ove-vc/src/vpc/builder.ts`

### Story 6.5 — VPC Publishing to Vault
*   **As a creator**, I want my VPC published to my vault.
*   **Acceptance Criteria**:
    *   Store VPC in creator's vault (encrypted)
    *   Publish VPC hash to vault DID DLR
    *   Make VPC discoverable via vault metadata
    *   **Code Location**: `packages/ove-vault-manager/src/vpc-publisher.ts`
    *   **Dependencies**: EPIC 7 (Producer Vaults)

---

## 🔍 Story Group C: Identity Risk Integration
**Target Package**: `packages/ove-risk/src/analyzers/identity/`

### Story 6.6 — Identity Risk Flag Clearance
*   **As a system**, I want to clear identity risk flags when VPC is present.
*   **Acceptance Criteria**:
    *   Check for VPC in trust analysis
    *   Clear `device_unverified` flag if VPC exists
    *   Update trust score based on VPC presence
    *   Integrate with `TrustPolicyEngine`
    *   **Code Location**: `packages/ove-risk/src/analyzers/identity/vpc-analyzer.ts`
    *   **Dependencies**: EPIC 4 (ERR v1), EPIC 11 (ERR v2)

### Story 6.7 — Identity Verification Level Trust Boost
*   **As a system**, I want to apply trust boosts based on verification level.
*   **Acceptance Criteria**:
    *   Tier 1 (Stripe/Trinsic): +10 trust points
    *   Tier 1 (Patreon - email verified): +8 trust points
    *   Tier 2 (Human Passport): +5 trust points
    *   Patreon with social connections (YouTube/Instagram/Google): +3 additional points
    *   Patreon with active campaign (creator account): +2 additional points
    *   Multiple providers: additional +3 points
    *   Policy-driven (delegated to `TrustPolicyEngine`)
    *   **Code Location**: `packages/ove-risk/src/trust-policy.ts`

---

## 🔍 Story Group D: Persona Switching (v0)
**Target Package**: `apps/put-web/src/components/identity/`

### Story 6.8 — Persona Selection UI
*   **As a creator**, I want to choose which persona is public vs private.
*   **Acceptance Criteria**:
    *   UI to toggle "Public Visibility" for personas
    *   Show persona DID and verification status
    *   Display associated VPCs
    *   **Code Location**: `apps/put-web/src/pages/SettingsPage.tsx`

### Story 6.9 — Persona-VPC Linking
*   **As a system**, I want to link VPCs to specific personas.
*   **Acceptance Criteria**:
    *   Support multiple personas per creator
    *   Each persona can have its own VPC
    *   Store persona-VPC mappings in database
    *   **Code Location**: `apps/server-cloud/src/services/identity/personas.ts`

---

## 🔍 Story Group E: Frontend Integration
**Target Package**: `apps/put-web/src/`

### Story 6.10 — Identity Verification UI Flow
*   **As a creator**, I want a clear flow to verify my identity.
*   **Acceptance Criteria**:
    *   "Verify Identity" call-to-action after upload
    *   Provider selection screen
    *   OAuth redirect flow
    *   Verification status display
    *   VPC issuance confirmation
    *   **Code Location**: `apps/put-web/src/pages/VerifyIdentityPage.tsx`

### Story 6.11 — Identity Badge Display
*   **As a creator**, I want to see my verification status.
*   **Acceptance Criteria**:
    *   Display verification badge on profile
    *   Show verification provider(s)
    *   Show verification date
    *   Link to VPC credential
    *   **Code Location**: `apps/put-web/src/components/IdentityBadge.tsx`

---

## 📦 Package Structure

```
packages/
├── ove-schemas/src/
│   └── vpc.ts                    # VPC schema definition
├── ove-vc/src/
│   └── vpc/
│       ├── builder.ts           # VPC construction
│       └── verifier.ts          # VPC verification
apps/
├── server-cloud/src/services/identity/
│   ├── providers/
│   │   ├── stripe.ts            # Stripe Identity integration
│   │   ├── trinsic.ts           # Trinsic integration
│   │   ├── human-passport.ts    # Human Passport integration
│   │   └── patreon.ts           # Patreon identity extraction from Logto webhook
│   ├── sessions/
│   │   └── session-manager.ts   # Verification session tracking
│   └── personas.ts              # Persona-VPC linking
└── put-web/src/
    ├── pages/
    │   ├── VerifyIdentityPage.tsx
    │   └── SettingsPage.tsx
    └── components/
        └── IdentityBadge.tsx
```

---

## 🔄 Integration Points

### With EPIC 4 (ERR v1)
- Identity risk flags cleared when VPC present
- Trust score updated based on verification

### With EPIC 7 (Producer Vaults)
- VPC published to creator's vault
- VPC discoverable via vault DID

### With EPIC 11 (ERR v2)
- Identity signals integrated into multi-signal analysis
- Reputation scoring considers VPC presence

### With EPIC 13 (Persona DIDs)
- Foundation for multi-persona identity
- VPCs linked to specific personas

### With EPIC 2 (Patreon-Gated Vaults)
- Patreon identity extracted from Logto PostRegister webhook
- Patreon VPC issued automatically when Patreon identity present
- Patreon campaign data used for both vault access and identity verification
- Social connections from Patreon enhance trust signals

---

## 🚀 Usage Example

```typescript
// Identity verification flow (manual provider)
const session = await identityService.createSession({
  provider: 'stripe',
  creatorDid: 'did:key:z6Mk...'
});

// After OAuth callback
const verification = await identityService.completeVerification(sessionId);

// Issue VPC
const vpc = await vpcBuilder.build({
  subjectDid: creatorDid,
  provider: 'stripe',
  verificationLevel: 'tier1',
  evidenceHash: hash(verification.evidence)
});

// Automatic Patreon verification from Logto webhook
// (handled in Story 6.12)
const patreonVpc = await patreonIdentityService.extractFromWebhook({
  webhookPayload: logtoPostRegisterEvent,
  creatorDid: creatorDid
});
// Issues VPC automatically if Patreon identity valid

// Publish to vault
await vaultManager.publishVPC(creatorDid, vpc);

// Risk analysis now considers VPC
const analysis = await riskAnalyzer.analyze(metadata, {
  subjectDid: creatorDid,
  hasVPC: true,  // Clears identity risk flags
  vpcProviders: ['stripe', 'patreon'],  // Multiple providers boost trust
  socialConnections: ['youtube', 'instagram', 'google']  // Additional trust signals
});
```

---

## 📝 Notes

- **VPC Schema**: Should follow W3C Verifiable Credentials standard
- **Privacy**: Store verification evidence encrypted, only hash in VPC
- **Provider Flexibility**: Support multiple providers, allow creators to choose
- **Trust Policy**: Scoring delegated to `TrustPolicyEngine` (no hardcoded values)
- **Patreon Integration**: Patreon identity verification happens automatically via Logto PostRegister webhook - no separate OAuth flow needed. Patreon accounts with verified email count as Tier 1 verification, providing +8 trust points plus additional boosts for social connections and active campaigns.
- **Social Connections**: Patreon webhook includes social media connections (YouTube, Instagram, Google) which serve as additional trust signals and boost verification credibility.
- **Future**: EPIC 13 will extend this with full persona DID system and relationship credentials
