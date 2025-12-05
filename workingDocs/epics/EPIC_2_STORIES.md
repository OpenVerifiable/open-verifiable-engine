# EPIC 2: Patreon-Gated Vaults

**Goal**: Allow creators to host a private vault where paying Patreon supporters can access verified content.

**Status**: 🆕 New Epic

**Dependencies**: EPIC 1, EPIC 13 (Producer Vaults)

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
    *   **Code Location**: `apps/server-cloud/src/services/patreon/campaign.ts`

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
    *   Vault created automatically on Patreon connection
    *   Vault DID linked to creator DID
    *   Access restricted to patrons only
    *   **Code Location**: `apps/server-cloud/src/services/vault/patreon-vault.ts`

### Story 2.6 — Asset Mapping to Vault
*   **As a creator**, I want to add assets to my Patreon vault.
*   **Acceptance Criteria**:
    *   UI to select assets from uploads
    *   Map asset hash to vault
    *   Set tier requirements (optional)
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
    *   Manage access rules
    *   View earnings
    *   **Code Location**: `apps/put-web/src/pages/PatreonVaultPage.tsx`

---

## 🔍 Story Group D: Integration with EPIC 13
**Target Location**: `packages/ove-vault-manager/`

### Story 2.9 — Vault Infrastructure Dependency
*   **As a system**, I need vault infrastructure from EPIC 13.
*   **Acceptance Criteria**:
    *   Vault DID creation (from EPIC 13)
    *   Vault storage layout (from EPIC 13)
    *   Persona-based access (from EPIC 13)
    *   **Code Location**: Depends on `packages/ove-vault-manager/`

---

## 📝 Notes

- **Platform-Specific**: Patreon integration is OriginVault-specific, not in OVE core
- **Vault Dependency**: Requires EPIC 13 (Producer Vaults) to be completed first
- **Access Model**: Tier-based access control (different tiers see different content)






