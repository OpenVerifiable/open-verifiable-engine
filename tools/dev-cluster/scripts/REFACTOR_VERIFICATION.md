# Refactoring Verification Plan

## Overview
This document tracks the verification that the refactored `init-logto.sh` maintains 100% functional parity with the original script.

## Original Script Analysis

### Key Components (from /tmp/original-init-logto.sh - 1051 lines)

1. **Dependencies Installation**
   - ✅ `apk add --no-cache jq curl` (line 18)
   - ❌ No python3/pip/bcrypt (but may be needed for API key generation)

2. **Bootstrapper App Creation** (lines 50-97)
   - ✅ SQL injection to create bootstrapper app
   - ✅ Assign Management API role

3. **Access Token Retrieval** (lines 99-135)
   - ✅ Get token using bootstrapper credentials
   - ✅ Error handling if token fails

4. **Helper Functions** (lines 122-304)
   - ✅ `logto_api()` - API call wrapper
   - ✅ `vault_upsert()` - Vault key-value storage
   - ✅ `wait_for_studio()` - Studio readiness check
   - ✅ `import_test_issuer_did_to_veramo()` - DID import

5. **URL Configuration** (lines 306-354)
   - ✅ Frontend URL determination (ngrok vs localhost)
   - ✅ Tunnel URL handling
   - ✅ Redirect URI construction

6. **SPA Application Creation** (lines 356-442)
   - ✅ Check for existing apps
   - ✅ Update existing or create new
   - ✅ Handle duplicate apps

7. **Studio M2M Application** (lines 444-469)
   - ✅ Create M2M app
   - ✅ Force-set secret in database

8. **Backend M2M Application** (lines 471-496)
   - ❓ **NEEDS VERIFICATION** - Not in original (1051 lines), but may be in newer version

9. **Webhook Creation** (lines 498-631)
   - ✅ Check for existing webhooks
   - ✅ Create or reuse webhook
   - ✅ Retrieve signing key (API + DB fallback)
   - ✅ Store in Vault

10. **API Resource & Scopes** (lines 633-837)
    - ✅ Create API resource
    - ✅ Create 'all' scope
    - ✅ Create granular scopes (testnet, mainnet, common, admin)
    - ✅ Create Studio Access role
    - ✅ Assign scopes to role
    - ✅ Assign roles to Studio App
    - ✅ Assign Management API role to Backend App

11. **Admin User Creation** (lines 839-932)
    - ✅ Check for existing user
    - ✅ Create user if needed
    - ✅ Add to organization
    - ✅ Assign organization admin role
    - ✅ Assign all user roles
    - ✅ Update sign-in mode

12. **User Roles Creation** (lines 934-1189)
    - ✅ Create Portal role
    - ✅ Create Testnet role
    - ✅ Create Mainnet role
    - ✅ Create FeedbackAdmin role
    - ✅ Save role IDs to /shared/.env.logto
    - ✅ Store role IDs in Vault

13. **Scope Assignment to User Roles** (lines 1192-1313)
    - ✅ Assign common scopes to Portal
    - ✅ Assign testnet scopes to Testnet
    - ✅ Assign mainnet scopes to Mainnet
    - ✅ Verify critical scopes
    - ✅ Update admin user with roles

14. **Email Connector** (lines 1315-1489)
    - ✅ Check for existing SendGrid connector
    - ✅ Update or create connector
    - ✅ Configure email templates

15. **Sign-In Experience** (lines 1491-1588)
    - ✅ Get current settings
    - ✅ Update with verification codes + passkeys
    - ✅ Error handling for missing connector

16. **Configuration Saving** (lines 1590-1731)
    - ✅ Save SPA app ID
    - ✅ Save Studio app credentials
    - ✅ Save Backend app credentials (if exists)
    - ✅ Fetch M2M token for backend
    - ✅ Store in Vault
    - ✅ Save webhook secret
    - ✅ Save role IDs
    - ✅ Pass through Stripe/SendGrid vars
    - ✅ Save ngrok URLs

17. **Summary & Bootstrap** (lines 1733-1921)
    - ✅ Print summary
    - ❓ **NEEDS VERIFICATION** - Bootstrap customer section (lines 1811-1859)
    - ✅ Final verification tips

## Refactored Script Verification

### Library Files Created

1. ✅ `logto-api-lib.sh` - API helpers
2. ✅ `logto-bootstrap-lib.sh` - Bootstrapper & access token
3. ✅ `logto-apps-lib.sh` - Application creation
4. ✅ `logto-webhooks-lib.sh` - Webhook management
5. ✅ `logto-resources-lib.sh` - Resources & scopes
6. ✅ `logto-users-lib.sh` - User management
7. ✅ `logto-connectors-lib.sh` - Connectors & sign-in
8. ✅ `logto-config-lib.sh` - Configuration saving

### Function Mapping

| Original Location | Refactored Location | Status |
|------------------|---------------------|--------|
| Lines 35-48 | `wait_for_logto()` in logto-api-lib.sh | ✅ |
| Lines 50-97 | `ensure_bootstrapper_app()` in logto-bootstrap-lib.sh | ✅ |
| Lines 99-135 | `get_access_token()` in logto-bootstrap-lib.sh | ✅ |
| Lines 122-177 | `logto_api()` in logto-api-lib.sh | ✅ |
| Lines 184-204 | `vault_upsert()` in logto-api-lib.sh | ✅ |
| Lines 207-227 | `wait_for_studio()` in logto-api-lib.sh | ✅ |
| Lines 234-304 | `import_test_issuer_did_to_veramo()` in logto-bootstrap-lib.sh | ✅ |
| Lines 306-354 | `configure_urls()` in logto-config-lib.sh | ✅ |
| Lines 356-442 | `create_spa_application()` in logto-apps-lib.sh | ✅ |
| Lines 444-469 | `create_studio_m2m_application()` in logto-apps-lib.sh | ✅ |
| Lines 471-496 | `create_backend_m2m_application()` in logto-apps-lib.sh | ⚠️ **CHECK IF IN ORIGINAL** |
| Lines 498-631 | `create_webhook()` in logto-webhooks-lib.sh | ✅ |
| Lines 633-664 | `create_api_resource()` in logto-resources-lib.sh | ✅ |
| Lines 670-721 | `create_scopes()` in logto-resources-lib.sh | ✅ |
| Lines 723-837 | `create_studio_access_role()` in logto-resources-lib.sh | ✅ |
| Lines 839-874 | `create_admin_user()` in logto-users-lib.sh | ✅ |
| Lines 876-932 | `setup_admin_privileges()` in logto-users-lib.sh | ✅ |
| Lines 934-1189 | `create_user_roles()` in logto-users-lib.sh | ✅ |
| Lines 1192-1313 | `assign_scopes_to_user_roles()` in logto-users-lib.sh | ✅ |
| Lines 1315-1489 | `configure_email_connector()` in logto-connectors-lib.sh | ✅ |
| Lines 1491-1588 | `configure_sign_in_experience()` in logto-connectors-lib.sh | ✅ |
| Lines 1590-1731 | `save_configuration()` in logto-config-lib.sh | ✅ |
| Lines 1811-1859 | `bootstrap_customer()` in logto-bootstrap-lib.sh | ⚠️ **CHECK IF IN ORIGINAL** |

## Critical Issues to Verify

### 1. Backend M2M Application
- **Question**: Is this in the original script?
- **Action**: Check if lines 471-496 exist in original
- **Impact**: If not in original, may be new feature or missing

### 2. Bootstrap Customer Function
- **Question**: Is this in the original script?
- **Action**: Check if lines 1811-1859 exist in original
- **Impact**: If not in original, may be new feature or missing

### 3. Python3/Bcrypt Installation
- **Question**: Is this needed for API key generation?
- **Action**: Verify if create-api-key-lib.sh requires it
- **Impact**: May be missing dependency

### 4. Variable Scope & Export
- **Question**: Are all variables properly exported between functions?
- **Action**: Verify ACCESS_TOKEN, role IDs, app IDs are accessible
- **Impact**: Functions may not have access to required variables

### 5. File Writing Order
- **Question**: Does save_configuration write in correct order?
- **Action**: Verify .env.logto is created/updated correctly
- **Impact**: Frontend may not get correct config

## Test Plan

### Phase 1: Static Analysis
- [ ] Compare line-by-line for all critical operations
- [ ] Verify all API calls are present
- [ ] Verify all database operations are present
- [ ] Verify all file operations are present
- [ ] Verify all Vault operations are present

### Phase 2: Function Verification
- [ ] Test each library function independently
- [ ] Verify function signatures match usage
- [ ] Verify return values are handled correctly
- [ ] Verify error handling is preserved

### Phase 3: Integration Testing
- [ ] Run refactored script in test environment
- [ ] Compare output with original script
- [ ] Verify all created resources match
- [ ] Verify configuration files match
- [ ] Verify Vault storage matches

### Phase 4: Edge Case Testing
- [ ] Test with missing environment variables
- [ ] Test with existing resources
- [ ] Test with partial failures
- [ ] Test with Vault unavailable
- [ ] Test with database unavailable

## Next Steps

1. **Immediate**: Verify Backend M2M and Bootstrap Customer are in original
2. **Immediate**: Check if python3/bcrypt is actually needed
3. **High Priority**: Test variable scoping and exports
4. **High Priority**: Verify file writing order
5. **Medium Priority**: Create unit tests for each library function
6. **Medium Priority**: Create integration test script

## Status

- ⚠️ **PENDING VERIFICATION** - Need to confirm all functionality matches
- ⚠️ **PENDING TESTING** - Need to run in test environment
- ⚠️ **PENDING REVIEW** - Need human review of critical sections

