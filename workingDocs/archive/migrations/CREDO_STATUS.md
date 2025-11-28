# Credo Integration Update - Postgres Storage & Native Modules

## ✅ Progress

### 1. Native Modules Fixed
- Rebuilt `@hyperledger/aries-askar-nodejs` and `@hyperledger/anoncreds-nodejs` for Node.js v22.
- Verified native modules can be loaded.

### 2. Postgres Storage Configured
- **File**: `packages/ove-vc/src/credo/user-agent.ts`
- **Status**: ✅ Updated to use `OVE_DB_URL` (Postgres) for the wallet.
- **Details**: 
  - Connects to the existing Postgres database (`originvault` or from env).
  - Uses a dedicated wallet ID (`ove_wallet`) for the main server agent to avoid per-user DB creation issues.
  - Falls back to SQLite if Postgres config is invalid.

- **File**: `packages/ove-vc/scripts/generate-cred-def.ts`
- **Status**: ✅ Updated to use Postgres and handle DB creation.
- **Note**: The script now creates a dedicated `ove_wallet` database if it doesn't exist.

## 🚧 Remaining Issue: AnonCreds Binding

The `generate-cred-def` script is hitting an error:
`Cannot read properties of undefined (reading 'schemaFromJson')`

This indicates that the `anoncreds` native binding is not correctly registered with the Credo framework, despite our `registerAnoncreds` call. This is likely a version mismatch or configuration nuance with `@credo-ts/anoncreds` 0.5.x and the native bindings.

## 📋 Next Steps

1. **Restart the Server**:
   ```bash
   pnpm start
   ```
   Check logs for `✅ Credo agent initialized`. This will confirm that the Agent can start and connect to Postgres.

2. **Debug AnonCreds Binding**:
   If issuance fails (due to `schemaFromJson`), we need to investigate why `AnonCredsModule` isn't picking up the native implementation. We might need to explicitly pass the implementation in the module config or verify peer dependency versions.

3. **Test API**:
   Once the server is running, try the credential offer endpoint.


