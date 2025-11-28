# EPIC 8: Public Verification Explorer

**Goal**: Provide a public-facing, trust-enhancing viewer for any asset hash or DID.

**Status**: 🆕 New Epic

**Dependencies**: EPIC 1, EPIC 4

---

## 🔍 Story Group A: Verification Viewer
**Target App**: `apps/put-web`

### Story 8.1 — `/verify/<hash>` Viewer
*   **As a viewer**, I want to verify an asset by its hash.
*   **Acceptance Criteria**:
    *   Route: `/verify/<sha256>`
    *   No login required
    *   Public-facing design
    *   Mobile-friendly
    *   **Code Location**: `apps/put-web/src/pages/VerifyPage.tsx`

### Story 8.2 — Anchor Explorer (cheqd)
*   **As a viewer**, I want to see where the asset is anchored.
*   **Acceptance Criteria**:
    *   Display cheqd DLR information
    *   Show anchor timestamp
    *   Link to cheqd explorer
    *   Verify anchor integrity
    *   **Code Location**: `apps/put-web/src/components/verify/AnchorExplorer.tsx`

### Story 8.3 — Dossier Summary
*   **As a viewer**, I want to see a summary of the verification dossier.
*   **Acceptance Criteria**:
    *   Display PoU VC summary
    *   Show evidence layers (if public)
    *   Display trust record descriptor
    *   Show C2PA manifest summary (if present)
    *   **Code Location**: `apps/put-web/src/components/verify/DossierSummary.tsx`

---

## 🔍 Story Group B: Trust Score Display
**Target Package**: `packages/ove-risk`

### Story 8.4 — Trust Score Visualization
*   **As a viewer**, I want to see the asset's trust score.
*   **Acceptance Criteria**:
    *   Display trust score (0-100)
    *   Show score breakdown by category
    *   Visual indicators (badges, colors)
    *   Explain score factors
    *   **Code Location**: `apps/put-web/src/components/verify/TrustScore.tsx`

### Story 8.5 — Risk Flags Display
*   **As a viewer**, I want to see risk flags for the asset.
*   **Acceptance Criteria**:
    *   Display public risk flags only
    *   Color-coded by severity
    *   Tooltips with explanations
    *   Link to remediation steps
    *   **Code Location**: `apps/put-web/src/components/verify/RiskFlags.tsx`

---

## 🔍 Story Group C: Creator Identity Relationship
**Target Package**: `packages/ove-vc`

### Story 8.6 — Relationship to Creator Identity
*   **As a viewer**, I want to see the creator's identity (if disclosed).
*   **Acceptance Criteria**:
    *   Display creator DID (if public)
    *   Show VPC status (if public)
    *   Link to creator profile (if available)
    *   Respect privacy settings
    *   **Code Location**: `apps/put-web/src/components/verify/CreatorIdentity.tsx`

### Story 8.7 — Endorsement Display
*   **As a viewer**, I want to see endorsements for the creator.
*   **Acceptance Criteria**:
    *   Display VECs (if public)
    *   Show endorsement tier
    *   Display endorser DIDs (resolved to names if available)
    *   **Code Location**: `apps/put-web/src/components/verify/Endorsements.tsx`

---

## 🔍 Story Group D: Permalinks & Sharing
**Target App**: `apps/put-web`

### Story 8.8 — Permalink Support
*   **As a viewer**, I want to share verification links.
*   **Acceptance Criteria**:
    *   Permanent URLs for each asset hash
    *   Share button with copy link
    *   Social media sharing (Twitter, Facebook)
    *   QR code generation
    *   **Code Location**: `apps/put-web/src/components/verify/ShareButton.tsx`

### Story 8.9 — Embeddable Verification Widget
*   **As a platform**, I want to embed verification widgets.
*   **Acceptance Criteria**:
    *   Embeddable iframe/widget
    *   Configurable size and style
    *   API for programmatic embedding
    *   **Code Location**: `apps/put-web/src/components/verify/EmbedWidget.tsx`

---

## 📝 Notes

- **Public-facing**: No authentication required for viewing
- **Privacy-respecting**: Only public flags and data displayed
- **Mobile-friendly**: Responsive design for all devices
- **Integration**: Uses verification logic from OVE, UI from OriginVault
