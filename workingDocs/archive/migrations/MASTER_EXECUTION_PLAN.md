# Open Verifiable Engine: Master Execution Plan ("The Clean Sweep")

**Goal**: Stabilize the codebase, secure the SDK, and finalize Epic 2 for production release.
**Timeline**: 1 Week Sprint

---

## 1. Strategy: "Green Across the Board"

We have two repositories in different states:
- **Engine**: Epic 2 is feature-complete but has build/lint errors and missing documentation (ADRs).
- **SDK**: Functionally extracted but has security vulnerabilities and hygiene issues.

We will execute a parallel "Clean Sweep" to bring both to a release-ready state.

---

## 2. Execution Tracks

### Track A: SDK Security Sprint (Repo: `open-verifiable-id-sdk`)
**Owner**: Security Engineer
**Focus**: Vulnerabilities & Hygiene

1.  **Fix RNG**: Replace `Math.random()` with `react-native-get-random-values`.
2.  **Patch Dependencies**: Fix 49 known vulnerabilities (TypeORM, Axios, etc.).
3.  **Silence Logs**: Remove sensitive data leaks from console output.
4.  **Release**: Publish `v0.0.3`.

👉 *See `SECURITY_SPRINT_PLAN.md` for details.*

### Track B: Epic 2 Finalization (Repo: `open-verifiable-engine`)
**Owner**: Backend Engineer
**Focus**: Build Stability & Documentation

1.  **Fix Build**: Resolve TypeScript errors in `@ove/c2pa` and `@ove/schemas`.
2.  **Fix Lint**: Clean up `no-explicit-any` and unused variables.
3.  **Fix Tests**: Mock S3 in tests to prevent real AWS calls.
4.  **Write ADRs**: Document the architectural decisions (Custody, Dual Stack, Multi-Tenancy).

👉 *See `EPIC_2_FINISHING_PLAN.md` for details.*

---

## 3. Integration & Verification

Once both tracks are complete:

1.  **Update Engine Deps**: Pull the new secure SDK `v0.0.3` into Engine.
2.  **Full E2E Test**: Run the full Epic 2 integration suite.
3.  **Security Scan**: Re-run the audit on the combined system.

---

## 4. Success Criteria

- [ ] SDK Audit: **0 Critical/High Vulnerabilities**
- [ ] Engine Build: **Passes (Green CI)**
- [ ] Engine Tests: **100% Pass**
- [ ] Documentation: **ADRs 009, 010, 011 Created**

