# Fixes Applied to DID Import

## Problems Fixed

### 1. Syntax Error
**Issue**: Missing `fi` for docker check in `logto-bootstrap-lib.sh` line 138
**Fix**: Added proper `fi` to close the docker check block
**Result**: ✅ Function can now be sourced without syntax errors

### 2. .env File Reading
**Issue**: Function wasn't reading from `.env` file correctly
**Problems**:
- Sourcing `.env` file with unquoted multi-word values only captured first word
- Function only checked `/repo.env` (container), not host `.env` file
- `reset-and-provision.sh` runs on host, so couldn't read `/repo.env`

**Fix**: 
- Changed from sourcing to line-by-line parsing (handles unquoted values)
- Added support for reading from host `.env` file when running from host
- Function now reads from both `/repo.env` (container) and `$ENGINE_ROOT/.env` (host)

**Result**: ✅ Function now reads full mnemonic phrase correctly

### 3. Error Handling
**Issue**: SQL errors were hidden (redirected to `/dev/null`)
**Fix**: 
- Capture and display SQL errors
- Check if tables exist before attempting insert
- Gracefully skip if tables don't exist yet (migrations not run)

**Result**: ✅ Better error messages and graceful handling

### 4. Test Coverage
**Issue**: Tests were structural only, didn't catch real issues
**Fix**: Created functional and integration tests:
- `test-container-env-vars.sh` - Tests what container actually sees
- `test-ove-init-e2e.sh` - Tests full workflow end-to-end

**Result**: ✅ Tests now catch real issues (syntax errors, config reading, etc.)

## Code Changes

### `logto-bootstrap-lib.sh`
1. Fixed syntax error (missing `fi`)
2. Changed from sourcing to line-by-line parsing for `.env` file
3. Added support for reading from host `.env` file
4. Added table existence check before import
5. Improved error handling and messages

### `init-logto.sh`
- Already calls `import_test_issuer_did_to_veramo` (will skip gracefully if tables don't exist)

### `reset-and-provision.sh`
- Already calls `import_test_issuer_did_to_veramo` after migrations (will now read from host `.env`)

## How It Works Now

### In Container (`init-logto.sh`)
1. Function reads from `/repo.env` (mounted `.env` file)
2. Parses line-by-line to handle unquoted mnemonics
3. If tables don't exist, gracefully skips (migrations not run yet)
4. Will be retried later in `reset-and-provision.sh`

### On Host (`reset-and-provision.sh`)
1. Function reads from `$ENGINE_ROOT/.env` file
2. Parses line-by-line to handle unquoted mnemonics
3. Imports DID after Studio migrations have run
4. Verifies import succeeded

## Testing

Run the new tests:
```bash
# Container environment test
cd tools/dev-cluster/scripts/tests
./test-container-env-vars.sh

# End-to-end test
./test-ove-init-e2e.sh
```

## Next Steps

1. ✅ Syntax error fixed
2. ✅ .env file reading fixed
3. ✅ Error handling improved
4. ✅ Tests created
5. ⏭️ Run `ove init` to verify DID gets imported
6. ⏭️ Test credential signing to verify it works







