# EPIC 7: Persona DIDs & Relationship Credentials (FPP-aligned)

**Goal**: Introduce contextual, pairwise, privacy-preserving identity; allow endorsements, witnessed credentials, and trust graph beginnings.

**Status**: 🆕 New Epic

**Dependencies**: EPIC 6

---

## 🔍 Story Group A: Multi-DID Personas
**Target Package**: `packages/ove-vc/src/personas/`

### Story 7.1 — Multi-DID Persona Creation
*   **As a creator**, I want to create multiple personas with different DIDs.
*   **Acceptance Criteria**:
    *   Create persona with unique DID
    *   Link persona to creator account
    *   Support multiple personas per creator
    *   **Code Location**: `packages/ove-vc/src/personas/persona-factory.ts`

### Story 7.2 — Pairwise DID Generation
*   **As a system**, I want to generate pairwise DIDs for privacy-preserving relationships.
*   **Acceptance Criteria**:
    *   Generate unique DID per relationship
    *   Pairwise DID not linkable to public persona
    *   Support relationship-specific contexts
    *   **Code Location**: `packages/ove-vc/src/personas/pairwise-did.ts`

---

## 🔍 Story Group B: Verifiable Relationship Credential (VRC)
**Target Package**: `packages/ove-vc/src/credentials/`

### Story 7.3 — VRC Schema Definition
*   **As a system**, I want a schema for relationship credentials.
*   **Acceptance Criteria**:
    *   VRC schema (Zod + JSON-LD)
    *   Include: relationship type, parties, timestamp
    *   Support multiple relationship types
    *   **Code Location**: `packages/ove-schemas/src/vrc.ts`

### Story 7.4 — VRC Builder Service
*   **As a system**, I want to construct and sign VRCs.
*   **Acceptance Criteria**:
    *   Build VRC from relationship data
    *   Link to persona DIDs
    *   Sign using local cheqd-studio issuer
    *   Store VRC in database
    *   **Code Location**: `packages/ove-vc/src/credentials/vrc-builder.ts`

---

## 🔍 Story Group C: Verifiable Endorsement Credential (VEC)
**Target Package**: `packages/ove-vc/src/credentials/`

### Story 7.5 — VEC Schema Definition
*   **As a system**, I want a schema for endorsement credentials.
*   **Acceptance Criteria**:
    *   VEC schema (Zod + JSON-LD)
    *   Include: endorser, endorsee, tier, timestamp
    *   Support tier-based endorsements (Tier 1 TAO, Tier 2, Tier 3)
    *   **Code Location**: `packages/ove-schemas/src/vec.ts`

### Story 7.6 — VEC Builder Service
*   **As a system**, I want to construct and sign VECs.
*   **Acceptance Criteria**:
    *   Build VEC from endorsement data
    *   Link to endorser and endorsee DIDs
    *   Sign using local cheqd-studio issuer
    *   Store VEC in database
    *   **Code Location**: `packages/ove-vc/src/credentials/vec-builder.ts`

---

## 🔍 Story Group D: Witness Credentials
**Target Package**: `packages/ove-vc/src/credentials/`

### Story 7.7 — Witness Credential Schema
*   **As a system**, I want a schema for witness credentials.
*   **Acceptance Criteria**:
    *   Witness credential schema (Zod + JSON-LD)
    *   Include: witness DID, event, timestamp, signature
    *   Support multiple witness types
    *   **Code Location**: `packages/ove-schemas/src/witness.ts`

### Story 7.8 — Witness Credential Builder
*   **As a system**, I want to construct witness credentials.
*   **Acceptance Criteria**:
    *   Build witness credential from event data
    *   Link to witness DID
    *   Sign using witness key
    *   Store in database
    *   **Code Location**: `packages/ove-vc/src/credentials/witness-builder.ts`

---

## 🔍 Story Group E: Graph Model in Database
**Target Package**: `apps/server-cloud/src/database/`

### Story 7.9 — Relationship Graph Schema
*   **As a system**, I want to store relationship data in a graph model.
*   **Acceptance Criteria**:
    *   Graph database schema (Postgres with graph extensions or dedicated graph DB)
    *   Nodes: Personas, Assets, Credentials
    *   Edges: Relationships, Endorsements, Witnesses
    *   Query support for graph traversal
    *   **Code Location**: `apps/server-cloud/src/database/graph-schema.ts`

### Story 7.10 — Graph Query Service
*   **As a system**, I want to query the relationship graph.
*   **Acceptance Criteria**:
    *   Query endorsements for a DID
    *   Query relationships between personas
    *   Query trust paths
    *   **Code Location**: `apps/server-cloud/src/services/graph/graph-query.ts`

---

## 🔍 Story Group F: Frontend Integration
**Target App**: `apps/put-web`

### Story 7.11 — Persona Management UI
*   **As a creator**, I want to manage my personas.
*   **Acceptance Criteria**:
    *   View all personas
    *   Create new persona
    *   Set persona visibility (public/private)
    *   Link personas to VPCs
    *   **Code Location**: `apps/put-web/src/pages/PersonasPage.tsx`

### Story 7.12 — "Add Endorsement" Flow
*   **As a creator**, I want to endorse another creator.
*   **Acceptance Criteria**:
    *   UI to select endorsee
    *   Select endorsement tier
    *   Issue VEC
    *   Display endorsement confirmation
    *   **Code Location**: `apps/put-web/src/components/endorsement/EndorsementFlow.tsx`

### Story 7.13 — Trust Graph Explorer
*   **As a viewer**, I want to explore the trust graph.
*   **Acceptance Criteria**:
    *   Visual graph display
    *   Show relationships and endorsements
    *   Filter by persona or relationship type
    *   **Code Location**: `apps/put-web/src/components/graph/TrustGraphExplorer.tsx`

---

## 📝 Notes

- **FPP-aligned**: Follows Functional Privacy Principles for pairwise, contextual identity
- **Privacy-preserving**: Pairwise DIDs prevent cross-context correlation
- **Trust Graph**: Foundation for reputation and trust scoring (used in EPIC 11)
- **Integration**: EPIC 11 (ERR v2) already has endorsement verification, this extends that with full relationship graph
