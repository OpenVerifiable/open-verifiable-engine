# Technical Debt Assessment: Development Plan vs. Codebase Reality

**Date**: 2026-01-12  
**Status**: ✅ **Plan Aligns with Codebase Structure**

---

## Executive Summary

The technical debt plan **makes sense** and correctly maps to the current codebase architecture:

- **`c2pa-minimal` branch**: Critical items (Level 1 conformance blockers)
- **`demo` branch**: High/Medium priority items (full engine features)
- **Archived repos**: Legacy cleanup (not active development)

---

## Codebase Structure

### Active Development

1. **Open Verifiable Engine - `c2pa-minimal` branch**
   - **Purpose**: C2PA Level 1 Generator Product for conformance
   - **Status**: ✅ Production Ready
   - **Scope**: Minimal C2PA signing/validation only
   - **Packages**: `@ove/c2pa`, `@ove/engine-core`, `@ove/hashicorp-vault`, `@ove/cli`, `@ove/schemas`

2. **Open Verifiable Engine - `demo` branch**
   - **Purpose**: Full-featured engine
   - **Status**: Development (in progress)
   - **Scope**: Storage, VCs, risk analysis, multi-tenancy, vaults, trust frameworks
   - **Features**: Complete OVE with all capabilities
   - **Frontend**: `apps/put-web` (in progress, not complete)

### Archived (Legacy)

3. **`ov-vault-agent`** (OriginVault)
   - **Status**: ❌ ARCHIVED (2026-01-12)
   - **Reason**: First backend, superseded by OVE infrastructure
   - **Action**: Reference patterns only, do not build on

4. **`ov-public-utility-tool`** (OriginVault)
   - **Status**: ❌ ARCHIVED (2026-01-12)
   - **Reason**: Kitchen-sink platform, superseded by OVE infrastructure
   - **Action**: Reference patterns only, do not build on

---

## Technical Debt Plan Mapping

### ✅ Critical (Level 1 Conformance) → `c2pa-minimal` Branch

| Item | Status | Evidence | Timeline |
|------|--------|----------|----------|
| **1. Security Vulnerabilities in SDK** | ✅ **Addressed** | OVE uses `@contentauth/c2pa-node v0.5.0` (latest) | 1-2 weeks |
| **2. Dependency Version Conflicts** | ✅ **Addressed** | Monorepo with `pnpm` workspace, aligned versions | ~1 week |
| **3. Key Management (File → Vault)** | ✅ **Implemented** | HashiCorp Vault integration exists (`@ove/hashicorp-vault`) | ✅ Done |
| **4. CI/CD Security Automation** | ✅ **Implemented** | Trivy scanning, 90-day SLA enforcement | ✅ Done |

**Assessment**: ✅ **All critical items are addressed or in progress for `c2pa-minimal`**

**Estimated Time to Level 1 Readiness**: 6-8 weeks ✅ **Matches plan**

---

### 🔄 High Priority (Full Engine) → `demo` Branch

| Item | Status | Applies To | Timeline |
|------|--------|-----------|----------|
| **5. Frontend-Backend Architecture** | ⚠️ **Needs Work** | `demo` branch (full engine) | 3-4 weeks |
| **6. Vault Integration Beyond Signing** | ✅ **Planned** | `demo` branch (full engine) | 2-3 weeks |
| **7. Deprecated Dependencies** | ⚠️ **Needs Review** | Both branches | 1-2 months |

**Assessment**: ⚠️ **High priority items apply to `demo` branch, not `c2pa-minimal`**

**Note**: `c2pa-minimal` is stateless (no storage), so frontend-backend misalignment doesn't apply.

---

### 📋 Medium Priority (Production Scale) → `demo` Branch

| Item | Status | Applies To | Timeline |
|------|--------|-----------|----------|
| **8. Monolithic → Service Separation** | 📋 **Future** | `demo` branch (full engine) | 2-3 months |
| **9. Database Migration System** | 📋 **Future** | `demo` branch (full engine) | 1-2 weeks |
| **10. Horizontal Scaling Infrastructure** | 📋 **Future** | `demo` branch (full engine) | 1-2 months |

**Assessment**: ✅ **Medium priority items correctly deferred to full engine development**

---

## Key Insights

### ✅ What Makes Sense

1. **Separation of Concerns**
   - `c2pa-minimal`: Focused on conformance (critical items only)
   - `demo`: Full engine with all features (high/medium priority items)

2. **Timeline Alignment**
   - Critical items (6-8 weeks) → `c2pa-minimal` ✅
   - High/Medium items (3-12 months) → `demo` branch ✅

3. **Architecture Clarity**
   - Legacy repos archived (no active development)
   - New architecture in OVE (clean slate)

### ✅ Clarifications (Resolved)

1. **SDK Dependencies**
   - Plan mentions "identity SDK" vulnerabilities
   - `c2pa-minimal` doesn't use identity SDK
   - **Status**: Applies to `demo` branch (full engine) or legacy reference extraction

2. **Frontend Location**
   - `ov-public-utility-tool` is archived
   - **Status**: Frontend in progress at `apps/put-web` in `demo` branch (not complete)
   - **Action**: Continue development in `demo` branch

3. **Legacy Cleanup Scope**
   - Technical debt plan references legacy patterns
   - **Status**: ✅ **Reference extraction only** (not active migration)
   - **Action**: Extract useful patterns from archived repos, don't copy code

---

## Recommendations

### Immediate (c2pa-minimal)

1. ✅ **Continue conformance focus** - All critical items addressed
2. ✅ **Complete documentation** - 80% auto-generated, finish remaining 20%
3. ✅ **Submit to C2PA** - Ready for submission

### Short-term (demo branch)

1. **Complete frontend development**
   - **Location**: `apps/put-web` in `demo` branch (in progress)
   - **Status**: Not complete, continue development
   - **Action**: Finish PUT web frontend, integrate with OVE backend

2. **Review dependency tree**
   - Audit `demo` branch dependencies (including `apps/put-web`)
   - Identify deprecated/vulnerable packages
   - Address "identity SDK" vulnerabilities mentioned in plan

3. **Plan service separation**
   - Document current monolithic structure
   - Design microservices architecture
   - Extract patterns from legacy `ov-vault-agent` (reference only)

### Long-term (full engine)

1. **Reference extraction from legacy** ✅ **Clarified**
   - **Purpose**: Extract useful patterns from `ov-vault-agent` and `ov-public-utility-tool`
   - **Method**: Document patterns, don't copy code
   - **Scope**: Reference extraction only (not active migration)
   - **Technical debt plan**: Applies to this reference extraction work

2. **Build on OVE infrastructure**
   - Use migrated ADRs (053-084) as foundation
   - Follow OVE/OriginVault separation (ADR-0094)
   - Complete `apps/put-web` frontend in `demo` branch

---

## Conclusion

**✅ The development plan makes sense** with these clarifications:

1. **Critical items** → `c2pa-minimal` branch (✅ addressed)
2. **High/Medium items** → `demo` branch (📋 planned)
3. **Legacy cleanup** → Reference extraction only (not active development)

**Next Steps**:
1. ✅ Complete `c2pa-minimal` conformance submission
2. ✅ Continue `apps/put-web` frontend development in `demo` branch
3. ✅ Extract reference patterns from legacy repos (reference extraction)
4. Plan full engine development using OVE infrastructure ADRs

---

## References

- **C2PA Conformance**: `docs/conformance/`
- **Architecture Decisions**: `governance/adrs/` (053-084 migrated from OriginVault)
- **Deployment**: `docs/DEPLOYMENT.md`
- **Legacy Archive**: OriginVault repos marked ARCHIVED

