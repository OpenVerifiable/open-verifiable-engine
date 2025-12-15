# Comprehensive Testing Plan for Refactored init-logto.sh

## Executive Summary

The refactored script has been modularized into 8 library files. However, **critical differences** have been identified that need to be addressed before the refactored version can be considered functionally equivalent to the original.

## Critical Differences Found

### ❌ Features NOT in Original (1052 lines) but in Refactored

1. **Backend M2M Application Creation** (Lines 471-496 in refactored)
   - **Impact**: HIGH - Creates an application that doesn't exist in original
   - **Action**: REMOVE or verify this is an intentional new feature
   - **Location**: `create_backend_m2m_application()` in logto-apps-lib.sh

2. **Backend M2M Configuration Saving** (Lines 1620-1685 equivalent)
   - **Impact**: HIGH - Saves config that doesn't exist in original
   - **Action**: REMOVE from `save_configuration()` function
   - **Location**: logto-config-lib.sh

3. **Bootstrap Customer Function** (Lines 1811-1859 equivalent)
   - **Impact**: MEDIUM - Calls function that doesn't exist in original
   - **Action**: REMOVE call from main() function
   - **Location**: `bootstrap_customer()` in logto-bootstrap-lib.sh

4. **Python3/Bcrypt Installation** (Lines 19-21 in refactored)
   - **Impact**: LOW - May be needed for API key library (which original doesn't use)
   - **Action**: REMOVE if API key library loading is removed
   - **Location**: Main script setup section

5. **API Key Library Loading** (Lines 24-36 in refactored)
   - **Impact**: LOW - Original doesn't load this library
   - **Action**: REMOVE if matching original exactly
   - **Location**: Main script setup section

## Verification Status

### ✅ Functions Correctly Extracted

| Original Section | Refactored Location | Status |
|-----------------|---------------------|--------|
| Wait for Logto (35-48) | `wait_for_logto()` | ✅ VERIFIED |
| Bootstrapper app (50-97) | `ensure_bootstrapper_app()` | ✅ VERIFIED |
| Access token (99-135) | `get_access_token()` | ✅ VERIFIED |
| logto_api() (122-177) | logto-api-lib.sh | ✅ VERIFIED |
| vault_upsert() (184-204) | logto-api-lib.sh | ✅ VERIFIED |
| wait_for_studio() (207-227) | logto-api-lib.sh | ✅ VERIFIED |
| import_test_issuer_did() (234-304) | logto-bootstrap-lib.sh | ✅ VERIFIED |
| URL config (306-354) | `configure_urls()` | ✅ VERIFIED |
| SPA app (356-442) | `create_spa_application()` | ✅ VERIFIED |
| Studio M2M (444-469) | `create_studio_m2m_application()` | ✅ VERIFIED |
| Webhook (498-631) | `create_webhook()` | ✅ VERIFIED |
| API resource (633-664) | `create_api_resource()` | ✅ VERIFIED |
| Scopes (670-721) | `create_scopes()` | ✅ VERIFIED |
| Studio role (723-837) | `create_studio_access_role()` | ✅ VERIFIED |
| Admin user (839-874) | `create_admin_user()` | ✅ VERIFIED |
| Admin privileges (876-932) | `setup_admin_privileges()` | ✅ VERIFIED |
| User roles (934-1189) | `create_user_roles()` | ✅ VERIFIED |
| Scope assignment (1192-1313) | `assign_scopes_to_user_roles()` | ✅ VERIFIED |
| Email connector (1315-1489) | `configure_email_connector()` | ✅ VERIFIED |
| Sign-in exp (1491-1588) | `configure_sign_in_experience()` | ✅ VERIFIED |
| Config saving (1590-1731) | `save_configuration()` | ⚠️ **HAS EXTRA** |
| Summary (1733-1908) | `print_summary()` | ✅ VERIFIED |

### ❌ Missing or Extra Features

- ❌ Backend M2M app creation - **EXTRA** (not in original)
- ❌ Backend M2M config saving - **EXTRA** (not in original)
- ❌ Bootstrap customer - **EXTRA** (not in original)
- ⚠️ Python3/bcrypt - **EXTRA** (not in original, but may be needed)
- ⚠️ API key library - **EXTRA** (not in original)

## Required Actions

### Phase 1: Remove Non-Original Features

1. **Remove Backend M2M Application**
   - Remove `create_backend_m2m_application()` call from main()
   - Remove function from logto-apps-lib.sh (or keep but don't call)
   - Remove BACKEND_APP_ID variables from main()

2. **Remove Backend M2M Config Saving**
   - Remove backend app saving logic from `save_configuration()`
   - Remove M2M token fetching
   - Remove Vault storage for backend credentials

3. **Remove Bootstrap Customer**
   - Remove `bootstrap_customer()` call from main()
   - Keep function in library but don't call it

4. **Remove Python3/Bcrypt** (if API key lib removed)
   - Remove pip install bcrypt line
   - Remove python3/py3-pip from apk add

5. **Remove API Key Library Loading** (if not needed)
   - Remove library loading section
   - Note: This may be needed if bootstrap_customer is kept

### Phase 2: Variable Scope Verification

Verify these critical variables are properly accessible:
- [ ] ACCESS_TOKEN (exported in main)
- [ ] SPA_APP_ID (returned from function)
- [ ] STUDIO_APP_ID (returned from function)
- [ ] WEBHOOK_ID, WEBHOOK_SECRET (returned from function)
- [ ] RESOURCE_ID (returned from function)
- [ ] ADMIN_USER_ID (returned from function)
- [ ] DEFAULT_ROLE_ID, TESTNET_ROLE_ID, MAINNET_ROLE_ID (exported from function)
- [ ] FRONTEND_REDIRECT_URIS, FRONTEND_POST_LOGOUT_URIS (exported from function)

### Phase 3: File Writing Order Verification

Original writes to .env.logto in this order:
1. VITE_LOGTO_APP_ID (line 877) - **OVERWRITES** file with `>`
2. LOGTO_STUDIO_APP_ID and secrets (lines 886-892) - **APPENDS** with `>>`
3. LOGTO_WEBHOOK_SECRET (line 897) - **APPENDS** with `>>`
4. Stripe/SendGrid vars (lines 905-914) - **APPENDS** with `>>`
5. LOGTO_ADMIN_USERNAME (line 916) - **APPENDS** with `>>`
6. Ngrok URLs (lines 919-927) - **APPENDS** with `>>`
7. Role IDs (lines 626-637) - **APPENDS** with `>>` (written earlier in original)

**Issue**: In refactored, role IDs are saved in `save_configuration()` which is called AFTER SPA app creation. Need to verify order matches.

### Phase 4: Testing Checklist

#### Static Analysis Tests
- [ ] All API calls present and correct
- [ ] All database operations present and correct
- [ ] All file operations present and correct
- [ ] All Vault operations present and correct
- [ ] All error handling preserved
- [ ] All variable checks preserved

#### Functional Tests
- [ ] Run original script in test environment
- [ ] Run refactored script in test environment
- [ ] Compare created resources (apps, roles, scopes, webhooks)
- [ ] Compare .env.logto file contents
- [ ] Compare Vault storage
- [ ] Compare database state

#### Edge Case Tests
- [ ] Test with missing environment variables
- [ ] Test with existing resources (idempotency)
- [ ] Test with partial failures
- [ ] Test with Vault unavailable
- [ ] Test with database unavailable
- [ ] Test with Logto slow to start

## Implementation Priority

### HIGH PRIORITY (Must Fix)
1. Remove Backend M2M app creation
2. Remove Backend M2M config saving
3. Verify file writing order matches original
4. Verify variable scoping

### MEDIUM PRIORITY (Should Fix)
1. Remove bootstrap_customer call (or document as new feature)
2. Verify all error handling matches

### LOW PRIORITY (Nice to Have)
1. Remove python3/bcrypt if not needed
2. Remove API key library loading if not needed
3. Add unit tests for each library function

## Next Steps

1. **IMMEDIATE**: Create a version that matches original exactly (remove extra features)
2. **IMMEDIATE**: Fix file writing order if needed
3. **HIGH**: Test in isolated environment
4. **HIGH**: Compare outputs side-by-side
5. **MEDIUM**: Document any intentional differences
6. **MEDIUM**: Create automated test suite

## Decision Required

**Question**: Should the refactored version:
- **Option A**: Match the original EXACTLY (remove all extra features)
- **Option B**: Keep new features but clearly document them as additions

**Recommendation**: Option A for initial verification, then Option B if new features are intentional.

