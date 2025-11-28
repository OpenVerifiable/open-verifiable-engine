# WorkingDocs Cleanup Plan

**Date**: 2025-01-27  
**Status**: Proposed

---

## Categories

### 1. Archive (Completed/Historical) → Move to `archive/`

These documents represent completed work or historical migrations:

- ✅ `EPIC_1_COMPLETION.md` - Epic 1 is done
- ✅ `EPIC_1_PRODUCTION_AUDIT.md` - Historical audit
- ✅ `MIGRATION_CHECKLIST.md` - Completed migration
- ✅ `MIGRATION_EXECUTION_PLAN.md` - Completed migration
- ✅ `MIGRATION_SUMMARY.md` - Completed migration
- ✅ `AWS_SDK_V3_MIGRATION.md` - Completed migration
- ✅ `SDK_VERAMO_INTEGRATION.md` - Completed integration
- ✅ `STUDIO_EXTRACTION_PLAN.md` - Completed extraction
- ✅ `STUDIO_EXTRACTION_RULES.md` - Completed extraction
- ✅ `STUDIO_FUTURE_REFACTOR.md` - Future planning (can archive)
- ✅ `CREDO_INTEGRATION_SUMMARY.md` - Completed integration
- ✅ `CREDO_STATUS.md` - Historical status
- ✅ `EPIC_2_TESTING_REAL_DEPS.md` - Historical testing notes
- ✅ `CURRENT_STATUS.md` - Outdated (mentions Epic 0/1 only)
- ✅ `NEXT_STEPS.md` - Outdated (mentions Week 6/7 consolidation)
- ✅ `EPIC_2_FINISHING_PLAN.md` - Epic 2 is complete
- ✅ `MASTER_EXECUTION_PLAN.md` - Completed sprint plan

**Action**: Create `workingDocs/archive/` and move these files.

---

### 2. Move to Root (Project Files)

These should be in the repository root, not workingDocs:

- ✅ `CODE_OF_CONDUCT.md` → `CODE_OF_CONDUCT.md` (root)
- ✅ `CHANGELOG.md` → `CHANGELOG.md` (root)
- ✅ `SECURITY.md` → `SECURITY.md` (root)

**Action**: Move to repository root.

---

### 3. Consolidate Duplicates

#### A. Getting Started Guides
- `GETTING_STARTED.md` - CLI-focused setup
- `QUICK_START.md` - Script-based setup
- `CLI_AND_SETUP.md` - CLI documentation

**Action**: Merge into single `GETTING_STARTED.md` with sections for both approaches.

#### B. Testing Documentation
- `COMPLETE_TEST_REPORT.md` - DIDComm test report (historical)
- `TEST_COVERAGE_SUMMARY.md` - Current coverage (keep)
- `EPIC_2_TESTING_SUMMARY.md` - Epic 2 testing (keep, but update)
- `TESTING_NOW.md` - Quick reference (keep)
- `E2E_TEST_GUIDE.md` - E2E guide (keep)
- `E2E_AUTH_TESTING.md` - Auth testing (keep)
- `INTEGRATION_TESTING.md` - Integration guide (keep)

**Action**: 
- Archive `COMPLETE_TEST_REPORT.md` (historical)
- Keep others but organize into `testing/` subdirectory

---

### 4. Keep & Organize (Active Docs)

#### Active Roadmaps
- ✅ `ROADMAP.md` - Main epic roadmap (keep)
- ✅ `ERR_ROADMAP.md` - ERR implementation roadmap (keep)

#### Active Design Docs
- ✅ `FLAG_REGISTRY_DESIGN.md` - Flag registry design (keep)
- ✅ `DIDCOMM_ARCHITECTURE.md` - DIDComm architecture (keep)
- ✅ `SECURITY_MODEL.md` - Security architecture (keep)
- ✅ `IDEMPOTENCY_AND_RECOVERY.md` - Technical design (keep)

#### Active Status/Progress
- ✅ `EPIC_2_COMPLETION_CHECKLIST.md` - Epic 2 status (keep, update)
- ✅ `TEST_COVERAGE_SUMMARY.md` - Current coverage (keep)

#### Active Technical Guides
- ✅ `BUILD_NATIVE_MODULES.md` - Build instructions (keep)
- ✅ `DEPENDENCY_CHAIN.md` - Dependency documentation (keep)
- ✅ `ADMIN_SETUP_WIZARD.md` - Admin setup (keep)

---

## Proposed Structure

```
workingDocs/
├── README.md                    # Index of all docs
├── archive/                     # Historical/completed docs
│   ├── epic-1/
│   ├── migrations/
│   └── studio-extraction/
├── testing/                     # Testing documentation
│   ├── TEST_COVERAGE_SUMMARY.md
│   ├── EPIC_2_TESTING_SUMMARY.md
│   ├── TESTING_NOW.md
│   ├── E2E_TEST_GUIDE.md
│   ├── E2E_AUTH_TESTING.md
│   └── INTEGRATION_TESTING.md
├── design/                      # Design documents
│   ├── FLAG_REGISTRY_DESIGN.md
│   ├── DIDCOMM_ARCHITECTURE.md
│   └── SECURITY_MODEL.md
├── guides/                      # User/developer guides
│   ├── GETTING_STARTED.md       # Consolidated
│   ├── BUILD_NATIVE_MODULES.md
│   └── ADMIN_SETUP_WIZARD.md
├── roadmaps/                    # Roadmaps
│   ├── ROADMAP.md
│   └── ERR_ROADMAP.md
└── technical/                   # Technical deep-dives
    ├── IDEMPOTENCY_AND_RECOVERY.md
    ├── DEPENDENCY_CHAIN.md
    └── EPIC_2_COMPLETION_CHECKLIST.md
```

---

## Execution Steps

1. **Create directory structure**
   ```bash
   mkdir -p workingDocs/{archive/{epic-1,migrations,studio-extraction},testing,design,guides,roadmaps,technical}
   ```

2. **Move archived files**
   - Move completed/historical docs to `archive/` subdirectories

3. **Move project files to root**
   - Move CODE_OF_CONDUCT.md, CHANGELOG.md, SECURITY.md

4. **Consolidate duplicates**
   - Merge GETTING_STARTED.md + QUICK_START.md + CLI_AND_SETUP.md
   - Archive COMPLETE_TEST_REPORT.md

5. **Organize active docs**
   - Move files to appropriate subdirectories

6. **Create README.md**
   - Index of all documentation with descriptions

---

## Files to Delete (After Archiving)

None - we'll archive everything for historical reference.

---

## Estimated Impact

- **Before**: 39 files in flat directory
- **After**: ~15 active files organized into 5 categories + archive
- **Reduction**: ~60% reduction in visible files
- **Clarity**: Much easier to find relevant documentation

