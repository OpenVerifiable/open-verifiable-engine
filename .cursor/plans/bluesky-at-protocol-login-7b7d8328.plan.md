<!-- 7b7d8328-e64b-4cd9-8a37-6788030545e1 25d8018c-a312-4c0b-9449-c6627db0a3b1 -->
# Bluesky Init Auto-Fix Plan

## Problem Statement

The current `ove init` implementation only sets Bluesky defaults for *missing* configuration values. When a user upgrades or re-runs `ove init` after a bug fix:

1. **Old (incorrect) values in Vault are preserved** (e.g., `BLUESKY_CLIENT_ID=/client-id` instead of metadata URI)
2. **The user must manually delete Vault keys** before re-running init
3. **Logto connector config becomes stale** and doesn't auto-update

This creates a poor developer experience and leads to confusing PAR errors like:

- `invalid_client_metadata: Unexpected response Content-Type (text/plain)` 
- `JWKS URI required for private_key_jwt but not configured`

## Solution Overview

Add **validation and auto-correction logic** to `ove init` that:

1. Detects invalid Bluesky configuration patterns
2. Automatically corrects them (with user notification)
3. Updates Vault directly when corrections are made
4. Triggers Logto connector reconfiguration

## Implementation Plan

### Phase 1: Add Bluesky Config Validation

**File: `packages/ove-cli/src/utils/bluesky-validation.ts` (NEW)**

Create a validation module that checks for common Bluesky config issues:

```typescript
export interface BlueskyConfigValidation {
  isValid: boolean;
  issues: string[];
  corrections: Map<string, string>;
}

export function validateBlueskyConfig(
  sharedValues: Map<string, string>,
  publicEndpoint: string
): BlueskyConfigValidation {
  const issues: string[] = [];
  const corrections = new Map<string, string>();
  
  const clientId = sharedValues.get('BLUESKY_CLIENT_ID');
  const clientMetadataUri = sharedValues.get('BLUESKY_CLIENT_METADATA_URI');
  const jwksUri = sharedValues.get('BLUESKY_JWKS_URI');
  const tokenAuthMethod = sharedValues.get('BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD');
  
  // Rule 1: BLUESKY_CLIENT_ID should point to metadata JSON, not /client-id
  if (clientId && clientId.endsWith('/client-id')) {
    issues.push('BLUESKY_CLIENT_ID points to text endpoint instead of JSON metadata');
    const correctValue = clientMetadataUri || 
      `${publicEndpoint}/.well-known/oauth-client-metadata.json`;
    corrections.set('BLUESKY_CLIENT_ID', correctValue);
  }
  
  // Rule 2: BLUESKY_CLIENT_ID should match BLUESKY_CLIENT_METADATA_URI
  if (clientId && clientMetadataUri && clientId !== clientMetadataUri) {
    issues.push('BLUESKY_CLIENT_ID and BLUESKY_CLIENT_METADATA_URI mismatch');
    corrections.set('BLUESKY_CLIENT_ID', clientMetadataUri);
  }
  
  // Rule 3: BLUESKY_JWKS_URI required for private_key_jwt
  if (tokenAuthMethod === 'private_key_jwt' && !jwksUri) {
    issues.push('BLUESKY_JWKS_URI missing (required for private_key_jwt)');
    corrections.set('BLUESKY_JWKS_URI', `${publicEndpoint}/.well-known/jwks.json`);
  }
  
  // Rule 4: All URLs must match publicEndpoint domain
  const expectedDomain = new URL(publicEndpoint).origin;
  for (const [key, value] of [
    ['BLUESKY_CLIENT_ID', clientId],
    ['BLUESKY_CLIENT_METADATA_URI', clientMetadataUri],
    ['BLUESKY_JWKS_URI', jwksUri],
  ]) {
    if (value && !value.startsWith(expectedDomain)) {
      issues.push(`${key} domain mismatch (expected ${expectedDomain})`);
      const path = value.split('/').slice(3).join('/');
      corrections.set(key, `${expectedDomain}/${path}`);
    }
  }
  
  return {
    isValid: issues.length === 0,
    issues,
    corrections,
  };
}
```

**Add tests in `packages/ove-cli/src/__tests__/bluesky-validation.test.ts`:**

- Detects `/client-id` endpoint issue
- Detects missing JWKS URI
- Detects domain mismatches
- Suggests correct values

### Phase 2: Update `applyBlueskyDefaults` to Validate and Correct

**File: `packages/ove-cli/src/commands/init.ts`**

Modify the `applyBlueskyDefaults` function:

```typescript
export function applyBlueskyDefaults(
  sharedValues: Map<string, string>,
  publicEndpoint: string,
  options: { forceCorrect?: boolean } = {}
): { applied: string[]; corrected: string[] } {
  const applied: string[] = [];
  const corrected: string[] = [];
  
  // First, set missing defaults
  if (!sharedValues.get('BLUESKY_CLIENT_METADATA_URI')) {
    const value = `${publicEndpoint}/.well-known/oauth-client-metadata.json`;
    sharedValues.set('BLUESKY_CLIENT_METADATA_URI', value);
    applied.push('BLUESKY_CLIENT_METADATA_URI');
  }

  if (!sharedValues.get('BLUESKY_CLIENT_ID')) {
    const metadataUri =
      sharedValues.get('BLUESKY_CLIENT_METADATA_URI') ??
      `${publicEndpoint}/.well-known/oauth-client-metadata.json`;
    sharedValues.set('BLUESKY_CLIENT_ID', metadataUri);
    applied.push('BLUESKY_CLIENT_ID');
  }

  if (!sharedValues.get('BLUESKY_JWKS_URI')) {
    sharedValues.set('BLUESKY_JWKS_URI', `${publicEndpoint}/.well-known/jwks.json`);
    applied.push('BLUESKY_JWKS_URI');
  }
  
  if (!sharedValues.get('BLUESKY_SCOPE')) {
    sharedValues.set('BLUESKY_SCOPE', 'atproto transition:generic');
    applied.push('BLUESKY_SCOPE');
  }
  
  if (!sharedValues.get('BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD')) {
    sharedValues.set('BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD', 'private_key_jwt');
    applied.push('BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD');
  }
  
  // Then, validate existing config and apply corrections
  const validation = validateBlueskyConfig(sharedValues, publicEndpoint);
  
  if (!validation.isValid) {
    for (const [key, correctValue] of validation.corrections) {
      const oldValue = sharedValues.get(key);
      sharedValues.set(key, correctValue);
      corrected.push(`${key} (was: ${oldValue}, now: ${correctValue})`);
    }
  }
  
  return { applied, corrected };
}
```

**Update the call site in `runInit`:**

```typescript
// Prepopulate Bluesky/AT Protocol connector defaults
const publicEndpoint =
  sharedValues.get('OVE_PUBLIC_ENDPOINT') ||
  process.env.OVE_PUBLIC_ENDPOINT ||
  'http://localhost:3000';

const blueskyResult = applyBlueskyDefaults(sharedValues, publicEndpoint);

if (blueskyResult.applied.length > 0) {
  console.log(chalk.gray(`   Set Bluesky defaults: ${blueskyResult.applied.join(', ')}`));
}

if (blueskyResult.corrected.length > 0) {
  console.log(chalk.yellow(`   🔧 Auto-corrected Bluesky config:`));
  for (const correction of blueskyResult.corrected) {
    console.log(chalk.yellow(`      ${correction}`));
  }
}
```

### Phase 3: Sync Corrections to Vault

**File: `packages/ove-cli/src/commands/init.ts`**

After `syncSharedVariables`, add logic to push corrected Bluesky values back to Vault:

```typescript
// After syncSharedVariables...

// If Bluesky config was corrected, update Vault directly
if (blueskyResult.corrected.length > 0) {
  console.log(chalk.cyan('   📦 Syncing Bluesky corrections to Vault...'));
  
  try {
    const { syncBlueskyToVault } = await import('../utils/vault-sync.js');
    await syncBlueskyToVault(engineRoot, sharedValues, {
      keys: ['BLUESKY_CLIENT_ID', 'BLUESKY_CLIENT_METADATA_URI', 'BLUESKY_JWKS_URI']
    });
    console.log(chalk.green('   ✓ Vault updated with corrected Bluesky config'));
  } catch (error) {
    console.log(chalk.yellow(`   ⚠️  Could not sync to Vault: ${error instanceof Error ? error.message : 'Unknown error'}`));
  }
}
```

**Add `syncBlueskyToVault` helper in `packages/ove-cli/src/utils/vault-sync.ts`:**

```typescript
export async function syncBlueskyToVault(
  engineRoot: string,
  sharedValues: Map<string, string>,
  options: { keys: string[] }
): Promise<void> {
  if (!isVaultAccessible(engineRoot)) {
    throw new Error('Vault is not accessible');
  }
  
  for (const key of options.keys) {
    const value = sharedValues.get(key);
    if (!value) continue;
    
    const vaultPath = `kv/ove/config/public/${key}`;
    const { execSync } = await import('child_process');
    
    try {
      execSync(
        `docker exec -e VAULT_TOKEN=dev-root-token dev-cluster-vault-1 vault kv put ${vaultPath} value="${value}"`,
        { cwd: join(engineRoot, 'tools/dev-cluster'), stdio: 'pipe' }
      );
    } catch (error) {
      throw new Error(`Failed to update ${key} in Vault: ${error}`);
    }
  }
}
```

### Phase 4: Trigger Logto Connector Reconfiguration

**File: `packages/ove-cli/src/commands/init.ts`**

After Vault sync, ensure the Logto connector picks up the new values:

```typescript
// After syncing to Vault...

// Reconfigure Bluesky connector in Logto if config was corrected
if (blueskyResult.corrected.length > 0) {
  try {
    console.log(chalk.cyan('🔧 Updating Logto Bluesky connector with corrected config...'));
    
    const { join } = await import('path');
    const orchestratorPath = join(engineRoot, 'tools/dev-cluster/dist/reset-and-provision.js');
    const { ProvisioningOrchestrator } = await import(orchestratorPath);
    const orchestrator = new ProvisioningOrchestrator();
    
    await orchestrator.reconfigureBlueskyWithApiKey();
    
    console.log(chalk.green('✓ Logto Bluesky connector updated\n'));
  } catch (error: any) {
    console.log(chalk.yellow(`⚠️  Logto connector update: ${error.message || 'skipped'}\n`));
  }
}
```

### Phase 5: Add Tests

**New test file: `packages/ove-cli/src/__tests__/bluesky-validation.test.ts`**

- Test `validateBlueskyConfig` for all validation rules
- Test correction suggestions

**Update: `packages/ove-cli/src/__tests__/init-bluesky-config.test.ts`**

- Test that `applyBlueskyDefaults` returns correction info
- Test that corrections are applied to sharedValues
- Test with various invalid config scenarios

**New test: `packages/ove-cli/src/__tests__/bluesky-vault-sync.test.ts`**

- Test `syncBlueskyToVault` with mocked execSync
- Test error handling when Vault is not accessible

## Success Criteria

1. Running `ove init` after upgrading detects and fixes invalid Bluesky config automatically
2. User sees clear messages about what was corrected
3. Corrected values are synced to Vault
4. Logto connector is updated with corrected values
5. No manual Vault cleanup required
6. All tests pass
7. PAR flow works immediately after `ove init` completes

## TDD Implementation Order (Red-Green-Refactor)

### Iteration 1: Validation Module

**RED - Write failing tests first:**

1. Create `packages/ove-cli/src/__tests__/bluesky-validation.test.ts`

   - Test: detects `/client-id` endpoint issue
   - Test: detects missing JWKS URI for private_key_jwt
   - Test: detects client_id/metadata_uri mismatch
   - Test: detects domain mismatches
   - Test: returns correct suggestions
   - Test: validates correct config (no issues)

**GREEN - Implement minimal code to pass:**

2. Create `packages/ove-cli/src/utils/bluesky-validation.ts`

   - Implement `validateBlueskyConfig` function
   - All tests pass

**REFACTOR:**

3. Clean up validation logic if needed

### Iteration 2: Auto-Correction in applyBlueskyDefaults

**RED - Write failing tests first:**

4. Update `packages/ove-cli/src/__tests__/init-bluesky-config.test.ts`

   - Test: `applyBlueskyDefaults` detects and corrects `/client-id` issue
   - Test: returns list of applied defaults
   - Test: returns list of corrections made
   - Test: corrects missing JWKS URI
   - Test: corrects domain mismatches
   - Test: preserves valid existing values

**GREEN - Implement minimal code to pass:**

5. Update `packages/ove-cli/src/commands/init.ts`

   - Modify `applyBlueskyDefaults` to:
     - Call `validateBlueskyConfig`
     - Apply corrections to sharedValues
     - Return `{ applied: string[], corrected: string[] }`
   - All tests pass

**REFACTOR:**

6. Simplify correction logic if needed

### Iteration 3: Vault Sync Helper

**RED - Write failing tests first:**

7. Create `packages/ove-cli/src/__tests__/bluesky-vault-sync.test.ts`

   - Test: `syncBlueskyToVault` writes each key to Vault
   - Test: throws error when Vault not accessible
   - Test: handles execSync errors gracefully
   - Test: skips keys not in sharedValues

**GREEN - Implement minimal code to pass:**

8. Add `syncBlueskyToVault` to `packages/ove-cli/src/utils/vault-sync.ts`

   - Implement Vault write logic using execSync
   - All tests pass

**REFACTOR:**

9. Extract common Vault access patterns if needed

### Iteration 4: Integration into runInit

**RED - Write failing tests first:**

10. Update `packages/ove-cli/src/__tests__/init.test.ts` (or create integration test)

    - Test: init detects invalid config and logs corrections
    - Test: init syncs corrections to Vault (mocked)
    - Test: init triggers Logto reconfiguration after corrections (mocked)
    - Test: init completes successfully with corrected config

**GREEN - Implement minimal code to pass:**

11. Update `packages/ove-cli/src/commands/init.ts` `runInit` function

    - Call `applyBlueskyDefaults` and capture result
    - Log applied defaults and corrections
    - If corrections made, call `syncBlueskyToVault`
    - If corrections made, trigger Logto reconfiguration
    - All tests pass

**REFACTOR:**

12. Extract correction workflow into separate function if needed

### Iteration 5: End-to-End Validation

**RED - Write failing E2E test:**

13. Create `packages/ove-cli/src/__tests__/init-bluesky-correction-e2e.test.ts`

    - Test: full init flow with old config in mocked Vault
    - Verify corrected values written back to Vault
    - Verify .env files updated

**GREEN - Fix any issues:**

14. Fix any integration issues discovered by E2E test

    - All tests pass

### Iteration 6: Manual Testing & Documentation

15. Manual test with real Vault containing old config
16. Verify PAR flow works after auto-correction
17. Document auto-correction behavior in CLI help/README

### To-dos

- [ ] Create bluesky-validation.ts with config validation logic
- [ ] Add tests for validateBlueskyConfig function
- [ ] Update applyBlueskyDefaults to validate and correct existing config
- [ ] Add syncBlueskyToVault helper in vault-sync.ts
- [ ] Wire validation, Vault sync, and Logto reconfiguration into runInit
- [ ] Add tests for auto-correction flow in init.test.ts
- [ ] Manually test with old config in Vault to verify auto-correction
- [ ] Document auto-correction behavior in CLI help/README