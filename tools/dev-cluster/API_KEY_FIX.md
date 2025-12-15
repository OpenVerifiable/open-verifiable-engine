# API Key Mismatch Fix

## Problem

When running `ove init` multiple times, the script would:
1. Create a **new** API key each time (with a new random hash)
2. Insert it into the database (new row, different hash)
3. Store it in Vault (overwriting the old key)

**Result**: Database accumulates multiple API keys, but Vault only has the latest one. If studio-node cached or used an old key from Vault, it wouldn't match any key in the database → "Invalid API key" error.

## Root Cause

The original code used `ON CONFLICT ("apiKeyHash") DO NOTHING`, which only prevented inserting if the **same hash** already existed. Since each run generates a **new random key** with a **new hash**, conflicts never occurred, and multiple keys accumulated.

## Solution

**Modified**: `tools/dev-cluster/src/lib/create-api-key.ts`

**Changes**:
1. **Delete old System Admin API keys** before creating a new one
2. **Removed** `ON CONFLICT` clause (no longer needed since we clean up first)
3. **Added** logging to show how many old keys were deleted

**Code**:
```typescript
// Delete old System Admin API keys for this customer to prevent accumulation
// This ensures Vault and database stay in sync (only one key exists at a time)
console.error('  🗑️  [API Key Creation] Cleaning up old System Admin API keys...');
const customerIdEscaped = customerId.replace(/'/g, "''");
const deleteOldKeysQuery = `
  DELETE FROM "apiKey" 
  WHERE name = 'System Admin API Key (Auto-Init)' 
    AND "customerId" = '${customerIdEscaped}';
`;

try {
  const deleteResult = await this.docker.psql(finalDbName, deleteOldKeysQuery);
  // Check if any rows were deleted and log the count
  if (deleteResult && deleteResult.includes('DELETE')) {
    const match = deleteResult.match(/DELETE (\d+)/);
    const deletedCount = match ? parseInt(match[1], 10) : 0;
    if (deletedCount > 0) {
      console.error(`  ✅ [API Key Creation] Deleted ${deletedCount} old System Admin API key(s)`);
    }
  }
} catch (error) {
  // Non-fatal - continue with new key creation
  console.error('  ⚠️  [API Key Creation] Failed to delete old keys (non-fatal):', error);
}
```

## Benefits

1. **Idempotent**: Running `ove init` multiple times now produces the same result
2. **Consistent**: Vault and database always have matching API keys
3. **Safe**: Only deletes keys for the same customer (prevents accidental deletion)
4. **Non-fatal**: If cleanup fails, still creates the new key (graceful degradation)

## Testing

After this fix, running `ove init` multiple times will:
- ✅ Delete old System Admin API keys (if any)
- ✅ Create exactly one new API key
- ✅ Store it in both database and Vault
- ✅ Keep them in sync

**No more "Invalid API key" errors from mismatched keys!**

---

**Date**: 2024-12-13  
**Status**: ✅ Implemented and compiled  
**Files Modified**: `tools/dev-cluster/src/lib/create-api-key.ts`



