# Comprehensive Line-by-Line Comparison

## Original Script Structure (1052 lines)

### Section 1: Setup & Dependencies (Lines 1-33)
- ✅ Line 1: Shebang `#!/bin/sh`
- ✅ Line 2-3: Comment about set -e
- ✅ Line 6: CRITICAL_ERROR=0
- ✅ Lines 8-14: Header and debug output
- ✅ Lines 16-19: Install jq and curl
- ⚠️ **DIFFERENCE**: Original doesn't install python3/pip/bcrypt/postgresql-client
- ✅ Lines 21-33: Environment configuration display

### Section 2: Wait for Logto (Lines 35-48)
- ✅ Lines 35-48: Wait loop for Logto readiness
- **Location in refactored**: `wait_for_logto()` in logto-api-lib.sh

### Section 3: Bootstrapper App (Lines 50-97)
- ✅ Lines 50-97: SQL to create bootstrapper app
- **Location in refactored**: `ensure_bootstrapper_app()` in logto-bootstrap-lib.sh

### Section 4: Access Token (Lines 99-135)
- ✅ Lines 99-135: Get access token
- **Location in refactored**: `get_access_token()` in logto-bootstrap-lib.sh

### Section 5: Helper Functions (Lines 122-304)
- ✅ Lines 122-177: `logto_api()` function
- **Location in refactored**: logto-api-lib.sh
- ✅ Lines 184-204: `vault_upsert()` function
- **Location in refactored**: logto-api-lib.sh
- ✅ Lines 207-227: `wait_for_studio()` function
- **Location in refactored**: logto-api-lib.sh
- ✅ Lines 234-304: `import_test_issuer_did_to_veramo()` function
- **Location in refactored**: logto-bootstrap-lib.sh

### Section 6: URL Configuration (Lines 306-354)
- ✅ Lines 306-354: Frontend URL and redirect URI configuration
- **Location in refactored**: `configure_urls()` in logto-config-lib.sh

### Section 7: SPA Application (Lines 356-442)
- ✅ Lines 356-442: Create/update SPA application
- **Location in refactored**: `create_spa_application()` in logto-apps-lib.sh

### Section 8: Studio M2M Application (Lines 444-469)
- ✅ Lines 444-469: Create Studio M2M application
- **Location in refactored**: `create_studio_m2m_application()` in logto-apps-lib.sh

### Section 9: Backend M2M Application (Lines 471-496)
- ❌ **NOT IN ORIGINAL**: This section doesn't exist in the 1052-line original
- ⚠️ **ACTION REQUIRED**: Remove or verify this is a new feature

### Section 10: Webhook Creation (Lines 498-631)
- ✅ Lines 498-631: Create webhook with secret retrieval
- **Location in refactored**: `create_webhook()` in logto-webhooks-lib.sh

### Section 11: API Resource & Scopes (Lines 633-837)
- ✅ Lines 633-664: Create API resource
- **Location in refactored**: `create_api_resource()` in logto-resources-lib.sh
- ✅ Lines 670-721: Create scopes (all + granular)
- **Location in refactored**: `create_scopes()` in logto-resources-lib.sh
- ✅ Lines 723-837: Create Studio Access role and assign
- **Location in refactored**: `create_studio_access_role()` in logto-resources-lib.sh

### Section 12: Admin User (Lines 839-932)
- ✅ Lines 839-874: Create admin user
- **Location in refactored**: `create_admin_user()` in logto-users-lib.sh
- ✅ Lines 876-932: Setup admin privileges
- **Location in refactored**: `setup_admin_privileges()` in logto-users-lib.sh

### Section 13: User Roles (Lines 934-1189)
- ✅ Lines 934-970: Helper function `get_role_id_by_name()`
- **Location in refactored**: logto-users-lib.sh
- ✅ Lines 972-1009: Create Portal role
- ✅ Lines 1011-1032: Create Testnet role
- ✅ Lines 1034-1055: Create Mainnet role
- ✅ Lines 1085-1149: Save role IDs to .env.logto and Vault
- ✅ Lines 1151-1188: Create FeedbackAdmin role
- **Location in refactored**: `create_user_roles()` in logto-users-lib.sh

### Section 14: Scope Assignment (Lines 1192-1313)
- ✅ Lines 1192-1258: Assign scopes to user roles
- ✅ Lines 1260-1280: Verify critical scopes
- ✅ Lines 1282-1310: Update admin user with roles
- **Location in refactored**: `assign_scopes_to_user_roles()` in logto-users-lib.sh

### Section 15: Email Connector (Lines 1315-1489)
- ✅ Lines 1315-1489: Configure SendGrid email connector
- **Location in refactored**: `configure_email_connector()` in logto-connectors-lib.sh

### Section 16: Sign-In Experience (Lines 1491-1588)
- ✅ Lines 1491-1588: Configure sign-in experience
- **Location in refactored**: `configure_sign_in_experience()` in logto-connectors-lib.sh

### Section 17: Configuration Saving (Lines 1590-1731)
- ✅ Lines 1590-1603: Save SPA app ID
- ✅ Lines 1605-1618: Save Studio app credentials
- ❌ **NOT IN ORIGINAL**: Lines 1620-1685 (Backend M2M saving) - This doesn't exist in original
- ✅ Lines 1687-1706: Save webhook secret
- ✅ Lines 1708-1731: Save other config (Stripe, SendGrid, URLs)
- **Location in refactored**: `save_configuration()` in logto-config-lib.sh
- ⚠️ **ISSUE**: Backend M2M saving (lines 1620-1685) is NOT in original

### Section 18: Summary (Lines 1733-1921)
- ✅ Lines 1733-1809: Print summary
- ❌ **NOT IN ORIGINAL**: Lines 1811-1859 (Customer Bootstrap) - This doesn't exist in original
- ✅ Lines 1861-1908: Final verification and troubleshooting

## Critical Issues Found

### 1. Backend M2M Application Creation
- **Status**: ❌ NOT IN ORIGINAL
- **Lines in original**: N/A (doesn't exist)
- **Action**: Remove from refactored version OR verify this is an intentional new feature

### 2. Backend M2M Configuration Saving
- **Status**: ❌ NOT IN ORIGINAL  
- **Lines in original**: N/A (doesn't exist)
- **Action**: Remove from refactored version OR verify this is an intentional new feature

### 3. Bootstrap Customer Function
- **Status**: ❌ NOT IN ORIGINAL
- **Lines in original**: N/A (doesn't exist)
- **Action**: Remove from refactored version OR verify this is an intentional new feature

### 4. Python3/Bcrypt Installation
- **Status**: ⚠️ NOT IN ORIGINAL
- **Lines in original**: N/A (only installs jq and curl)
- **Action**: Verify if needed for API key generation, otherwise remove

### 5. API Key Library Loading
- **Status**: ⚠️ NOT IN ORIGINAL
- **Lines in original**: N/A (doesn't exist)
- **Action**: Verify if this is needed, otherwise remove

## Verification Checklist

### Must Have (from original)
- [x] Wait for Logto
- [x] Bootstrapper app creation
- [x] Access token retrieval
- [x] logto_api() function
- [x] vault_upsert() function
- [x] wait_for_studio() function
- [x] import_test_issuer_did_to_veramo() function
- [x] URL configuration
- [x] SPA application creation
- [x] Studio M2M application creation
- [x] Webhook creation
- [x] API resource creation
- [x] Scope creation (all + granular)
- [x] Studio Access role creation
- [x] Admin user creation
- [x] Admin privileges setup
- [x] User roles creation (Portal, Testnet, Mainnet, FeedbackAdmin)
- [x] Scope assignment to roles
- [x] Email connector configuration
- [x] Sign-in experience configuration
- [x] Configuration saving (SPA, Studio, webhook, roles)
- [x] Summary printing

### Should Remove (not in original)
- [ ] Backend M2M application creation
- [ ] Backend M2M configuration saving
- [ ] Bootstrap customer function call
- [ ] Python3/bcrypt installation (verify first)
- [ ] API key library loading (verify first)

## Next Steps

1. **IMMEDIATE**: Remove Backend M2M app creation (not in original)
2. **IMMEDIATE**: Remove Backend M2M config saving (not in original)  
3. **IMMEDIATE**: Remove bootstrap_customer call (not in original)
4. **VERIFY**: Check if python3/bcrypt is needed for create-api-key-lib.sh
5. **VERIFY**: Check if API key library loading is needed
6. **TEST**: Run side-by-side comparison in test environment
7. **VERIFY**: Ensure all variables are properly scoped and exported

