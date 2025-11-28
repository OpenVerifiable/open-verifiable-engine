# Epic 2: Finishing Plan

**Status**: Implementation Complete (90%)
**Goal**: Fix build/lint/test errors and finalize documentation.

---

## 1. Build & Lint Fixes (Priority: High)

### 1.1 TypeScript Errors (`@ove/c2pa`)
- **Issue**: Type mismatches with `{}` usage.
- **Fix**: Replace `{}` with `Record<string, unknown>` or specific interfaces.
- **Action**: Run `tsc --noEmit` in `packages/ove-c2pa` and fix all errors.

### 1.2 Schema Types (`@ove/schemas`)
- **Issue**: Missing `@veramo/core` types and Ajv import issues.
- **Fix**:
  - Ensure `@veramo/core` is a dev dependency.
  - Fix `import Ajv from 'ajv'` vs `import * as Ajv from 'ajv'` based on `esModuleInterop`.

### 1.3 Lint Cleanup
- **Issue**: `no-explicit-any` and unused variables.
- **Action**:
  - Run `pnpm lint` across the monorepo.
  - Auto-fix where possible (`--fix`).
  - Manually resolve explicit `any` usage in critical paths (Auth/VC).

---

## 2. Test Stabilization (Priority: High)

### 2.1 S3 Mocking
- **Issue**: Storage tests are hitting real AWS endpoints.
- **Fix**: Use `aws-sdk-client-mock` to mock S3 calls in `packages/ove-storage`.
- **File**: `packages/ove-storage/src/__tests__/adapters.test.ts`

### 2.2 Coverage Check
- **Action**: Run `pnpm test -- --coverage`.
- **Goal**: Ensure new Epic 2 services (`TenantService`, `StatusListManager`) have >80% coverage.

---

## 3. Documentation (Priority: Medium)

Create the missing Architecture Decision Records in `governance/adrs/`:

### 3.1 ADR 009: Custody & Control Model
- **Context**: How we handle "Custody" vs "Use Rights" credentials.
- **Decision**: Split into two distinct VC types to support CAWG 1.2.

### 3.2 ADR 010: Dual Stack (Veramo + Credo)
- **Context**: Why we use both libraries.
- **Decision**: Veramo for DID management (Legacy/Cheqd), Credo for high-performance AnonCreds/VPs.

### 3.3 ADR 011: Multi-Tenancy Architecture
- **Context**: How we isolate tenants.
- **Decision**: Row-Level Security (RLS) in Postgres + TenantContext middleware.

---

## 4. Execution Order

1.  **Fix Build** (Unblock CI)
2.  **Fix Tests** (Ensure logic is safe)
3.  **Fix Lint** (Code quality)
4.  **Write ADRs** (Knowledge transfer)

