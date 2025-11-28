# CLI Update Notes - App Starting Support

## Changes Made

### 1. Updated `services.ts`
- Added `engineRoot` parameter to `startServices()` function
- When `--all` or `--apps` flag is used, the CLI now starts apps using `pnpm dev:apps`
- This uses `concurrently` to start both backend and frontend together

### 2. How to Use

To start everything (infrastructure + apps):
```bash
ove start --all
```

To start only apps:
```bash
ove start --apps
```

To start only infrastructure (Docker services):
```bash
ove start --infra
# or just
ove start
```

## Admin User Bootstrap Update

The `init` command now ensures an Admin User is created in Logto during provisioning. This triggers a webhook to `cheqd-studio` to bootstrap the corresponding customer account, ensuring the engine has a valid identity for transactions without relying on hardcoded customer IDs.

## Implementation Note

The current `bin/ove.ts` is a wrapper that delegates to an external CLI. To use the local CLI implementation:

1. **Option A**: Update the wrapper to use the local implementation by changing line 20-24 in `bin/ove.ts` to prioritize the local CLI:
   ```typescript
   // Try local CLI first (packages/ove-cli)
   let cliPath = join(ENGINE_ROOT, 'packages', 'ove-cli', 'bin', 'ove.js');
   
   // If not found, try external CLI (backward compatibility)
   if (!existsSync(cliPath)) {
     cliPath = join(ENGINE_ROOT, '..', 'open-verifiable-id-cli', 'bin', 'ove.js');
   }
   ```

2. **Option B**: Restore the backup implementation (`bin/ove.ts.backup`) and update line 170 to pass `ENGINE_ROOT`:
   ```typescript
   const success = await startServices(COMPOSE_DIR, options, ENGINE_ROOT);
   ```

3. **Option C**: Build the CLI and use it directly:
   ```bash
   cd packages/ove-cli
   pnpm build
   pnpm link
   ```

## What `pnpm dev:apps` Does

The `dev:apps` script (defined in root `package.json`) runs:
```bash
concurrently --names 'BACKEND,FRONTEND' --prefix-colors 'blue,green' \
  'cd apps/server-cloud && npm run dev' \
  'cd apps/put-web && npm run dev'
```

This starts both apps in parallel with colored output, matching the behavior you saw when running `pnpm dev:apps` directly.
