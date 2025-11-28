# Consolidation - Next Steps

**Date**: 2025-01-XX  
**Status**: Week 6 Code Removal Complete ✅  
**Next**: Week 7 (CLI Consolidation)

---

## ✅ Just Completed (Week 6 - Code Removal)

### Removed Deprecated Re-Export Code
- ✅ Deleted `packages/ove-didcomm/src/agent.ts` (re-exported from SDK)
- ✅ Deleted `packages/ove-didcomm/src/relationship.ts` (re-exported from SDK)
- ✅ Updated `manager.ts` to import directly from SDK
- ✅ Updated `index.ts` to re-export SDK primitives (convenience only)
- ✅ Updated all app imports to use SDK directly
- ✅ Updated all test imports to use SDK directly
- ✅ Updated README with SDK import examples

### Result
- **No duplication**: All primitives come from SDK
- **Cleaner architecture**: Apps import SDK primitives directly
- **Domain logic preserved**: `DIDCommManager` stays in engine (uses `@ove/schemas`)

---

## 📋 Remaining Week 6 Tasks (Optional Documentation)

These are nice-to-have but not blocking:

- [ ] Update main Engine README with SDK dependency info
- [ ] Create internal architecture documentation
- [ ] Update consolidation progress docs

**Note**: These can be done in parallel with Week 7 work.

---

## 🎯 Next: Week 7 - CLI Consolidation

**Priority**: MEDIUM  
**Estimated Time**: 1 week  
**Target Repo**: `open-verifiable-id-cli` (currently empty)

### Tasks

#### 1. Copy ove-cli to Dedicated Repo
- [ ] Copy `packages/ove-cli/*` to `open-verifiable-id-cli/`
- [ ] Update `package.json`:
  - Name: `@openverifiable/cli`
  - Update repo URL
  - Update dependencies (add SDK)
- [ ] Update bin scripts and paths
- [ ] Verify all 8 existing commands still work:
  - `ove init`
  - `ove start`
  - `ove stop`
  - `ove status`
  - `ove config`
  - `ove logs`
  - `ove reset`
  - `ove connector`

#### 2. Add Identity Commands Using SDK
- [ ] Implement `ove identity did:create` (using SDK DIDManager)
- [ ] Implement `ove identity did:resolve <did>` (using SDK DIDManager)
- [ ] Implement `ove identity did:list` (using SDK DIDManager)
- [ ] Implement `ove identity vc:issue` (using SDK CredentialClient)
- [ ] Implement `ove identity vc:verify <credential>` (using SDK CredentialClient)
- [ ] Implement `ove identity key:generate` (using SDK KeyManager)
- [ ] Implement `ove identity key:import <key>` (using SDK KeyManager)
- [ ] Implement `ove identity key:export <keyId>` (using SDK KeyManager)

#### 3. Test Unified CLI
- [ ] Test all engine commands
- [ ] Test all identity commands
- [ ] Test integration between commands
- [ ] Update test suite (currently 95% coverage for ove-cli)

#### 4. Publish to npm (Optional - Can Defer)
- [ ] Publish as `@openverifiable/cli`
- [ ] Update installation instructions
- [ ] Create release notes

#### 5. Update Scripts and Documentation
- [ ] Update engine scripts to reference new CLI
- [ ] Update documentation
- [ ] Create migration guide for existing ove-cli users

---

## 📊 Current Status

| Phase | Status | Completion |
|-------|--------|------------|
| Phase 1: Planning & SDK Prep | ✅ Complete | 100% |
| Phase 2: Core Migrations | ✅ Complete | ~95% |
| Phase 3: Testing & Validation | ✅ Complete | 100% |
| Phase 4: Code Removal (Week 6) | ✅ Complete | 100% |
| Phase 5: CLI Consolidation (Week 7) | ⏳ Next | 0% |
| Phase 6: Cleanup & Release (Week 8) | ⏳ Pending | 0% |

**Overall**: ~70% Complete

---

## 🚀 Ready to Start Week 7?

**Prerequisites**:
- ✅ SDK has all needed primitives (DIDManager, CredentialClient, KeyManager)
- ✅ ove-cli is fully functional (8 commands, 95% coverage)
- ✅ `open-verifiable-id-cli` repo exists (empty, ready)

**First Step**: Copy `packages/ove-cli/*` to `open-verifiable-id-cli/` and update package.json

---

## 📝 Notes

### Architecture After Week 6
- **SDK**: All identity primitives (RelationshipManager, createDIDCommAgent, KeyManager, etc.)
- **Engine**: Uses SDK directly (no compatibility layer needed)
- **ove-didcomm**: Only contains domain-specific `DIDCommManager` (uses `@ove/schemas`)
- **No duplication**: All primitives come from SDK

### CLI Strategy
- **Dedicated repo**: Independent versioning, easier to find/install
- **Unified commands**: `ove identity`, `ove engine`, `ove cluster`
- **SDK-powered**: All identity operations use SDK

---

**Last Updated**: 2025-01-XX  
**Next Action**: Start Week 7 (CLI Consolidation)




