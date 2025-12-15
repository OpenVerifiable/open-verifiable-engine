# TypeScript Provisioning Scripts

This directory contains TypeScript implementations of the dev-cluster provisioning scripts, migrated from shell scripts for better type safety, testability, and maintainability.

## Overview

All shell scripts in `scripts/lib/` have been migrated to TypeScript modules in `src/lib/`. The main provisioning script `reset-and-provision.sh` has been migrated to `src/reset-and-provision.ts`.

## Project Structure

```
tools/dev-cluster/
├── src/
│   ├── lib/
│   │   ├── types.ts              # Type definitions
│   │   ├── docker-utils.ts       # Docker operations
│   │   ├── vault-client.ts       # Vault API client
│   │   ├── logto-api.ts          # Logto API client
│   │   ├── create-api-key.ts     # API key management
│   │   ├── logto-apps.ts         # Application creation
│   │   ├── logto-bootstrap.ts    # Bootstrap logic
│   │   ├── logto-config.ts       # Configuration management
│   │   ├── logto-connectors.ts   # Connector setup
│   │   ├── logto-resources.ts    # Resource/scope management
│   │   ├── logto-users.ts        # User and role management
│   │   └── logto-webhooks.ts     # Webhook creation
│   └── reset-and-provision.ts    # Main orchestrator
├── test/
│   ├── setup.ts                  # Test environment setup
│   ├── test-utils.ts             # Test utilities
│   ├── docker-utils.test.ts      # Docker utils tests
│   ├── vault-client.test.ts      # Vault client tests
│   ├── logto-api.test.ts         # Logto API tests
│   ├── create-api-key.test.ts    # API key tests
│   ├── logto-bootstrap.test.ts   # Bootstrap tests
│   └── reset-and-provision.test.ts # E2E tests
├── package.json                  # Dependencies and scripts
├── tsconfig.json                 # TypeScript configuration
└── vitest.config.ts              # Test framework configuration
```

## Installation

```bash
cd tools/dev-cluster
npm install
```

## Usage

### Build

```bash
npm run build
```

This compiles TypeScript to JavaScript in the `dist/` directory.

### Run Provisioning Script

```bash
# Development mode (with tsx for hot reload)
npm run dev

# Production mode (compiled)
npm run reset-and-provision
```

### Run Tests

```bash
# Run all tests
npm test

# Watch mode
npm run test:watch

# UI mode
npm run test:ui

# Integration tests only
npm run test:integration
```

## Testing Strategy

All tests are **integration tests** that run against actual Docker containers:

- **No mocking**: Tests interact with real Postgres, Vault, and Logto services
- **Sequential execution**: Tests run one at a time to avoid Docker conflicts
- **60s timeout**: Docker operations can be slow, so tests have extended timeouts
- **Automatic cleanup**: Each test cleans up after itself

### Prerequisites for Tests

1. Docker and `docker compose` must be available
2. Services must be startable via `docker compose up`
3. Test environment should be isolated (use test-specific compose files if needed)

### Running Tests

```bash
# Ensure Docker is running
docker ps

# Run all tests
npm test

# Run specific test file
npx vitest run test/vault-client.test.ts
```

## Migration from Shell Scripts

### Key Changes

1. **Type Safety**: All functions are typed with TypeScript interfaces
2. **Error Handling**: Structured try/catch instead of exit codes
3. **Modularity**: Functions are organized into classes and modules
4. **Testability**: All code can be unit tested with proper mocking
5. **ESM Modules**: Using modern ES modules instead of CommonJS

### Function Mapping

| Shell Script | TypeScript Module | Key Functions |
|-------------|-------------------|---------------|
| `create-api-key-lib.sh` | `create-api-key.ts` | `ApiKeyManager.createSystemAdminApiKey()` |
| `logto-api-lib.sh` | `logto-api.ts` | `LogtoApiClient`, `getAccessToken()` |
| `logto-apps-lib.sh` | `logto-apps.ts` | `createSpaApplication()`, `createStudioM2MApplication()` |
| `logto-bootstrap-lib.sh` | `logto-bootstrap.ts` | `ensureBootstrapperApp()`, `importTestIssuerDidToVeramo()` |
| `logto-config-lib.sh` | `logto-config.ts` | `configureUrls()`, `saveConfiguration()` |
| `logto-connectors-lib.sh` | `logto-connectors.ts` | `configureEmailConnector()`, `configureSignInExperience()` |
| `logto-resources-lib.sh` | `logto-resources.ts` | `createApiResource()`, `createScopes()`, `createStudioAccessRole()` |
| `logto-users-lib.sh` | `logto-users.ts` | `createAdminUser()`, `createUserRoles()`, `assignScopesToUserRoles()` |
| `logto-webhooks-lib.sh` | `logto-webhooks.ts` | `createWebhook()` |
| `reset-and-provision.sh` | `reset-and-provision.ts` | `ProvisioningOrchestrator.run()` |

## Environment Variables

The TypeScript scripts use the same environment variables as the shell scripts:

- `VAULT_ADDR` - Vault address (default: `http://vault:8200`)
- `VAULT_TOKEN` - Vault token (default: `dev-root-token`)
- `LOGTO_ADMIN_USERNAME` - Admin username (default: `admin`)
- `LOGTO_ADMIN_PASSWORD` - Admin password (default: `admin123`)
- `SENDGRID_API_KEY` - SendGrid API key (optional)
- `SENDGRID_FROM_EMAIL` - SendGrid sender email (optional)
- `NGROK_FRONTEND_URL` - Ngrok frontend URL (optional)
- `NGROK_TUNNEL_FRONTEND` - Ngrok tunnel URL (optional)

## Development

### Adding New Features

1. Add types to `src/lib/types.ts`
2. Implement functionality in appropriate module
3. Add tests in `test/`
4. Update documentation

### Debugging

```bash
# Run with Node.js debugger
node --inspect-brk dist/reset-and-provision.js

# Or use tsx for source maps
tsx --inspect src/reset-and-provision.ts
```

## Troubleshooting

### TypeScript Compilation Errors

```bash
# Check for type errors
npm run build

# Fix common issues
# - Ensure all imports use .js extension (ESM requirement)
# - Check that types are properly exported
```

### Test Failures

```bash
# Check Docker is running
docker ps

# Check service logs
docker compose logs postgres
docker compose logs vault
docker compose logs logto

# Run tests with verbose output
npx vitest run --reporter=verbose
```

### Vault Connection Issues

```bash
# Verify Vault is accessible
curl http://localhost:8200/v1/sys/health

# Check Vault token
echo $VAULT_TOKEN
```

## Migration Notes

- Shell scripts are preserved in `scripts/` for reference
- TypeScript code maintains the same behavior as shell scripts
- All functions are idempotent (safe to run multiple times)
- Error messages and logging match the original shell script output

## Future Improvements

- [ ] Add unit tests with mocks for faster CI
- [ ] Implement retry logic for flaky Docker operations
- [ ] Add progress bars for long-running operations
- [ ] Create CLI interface for individual operations
- [ ] Add dry-run mode for testing

## Contributing

When modifying provisioning logic:

1. Update the TypeScript implementation
2. Add or update tests
3. Verify behavior matches shell script (if still in use)
4. Update this documentation







