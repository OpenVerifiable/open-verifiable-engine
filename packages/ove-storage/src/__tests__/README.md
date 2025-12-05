# Integration Tests with Real Dependencies

These tests use **real dependencies** (Postgres, S3, etc.) instead of mocks to ensure the code actually works in production.

## Why Real Dependencies?

Mocks can give a false sense of security. If your mocks don't accurately reflect real behavior, you might have bugs in production that tests didn't catch. Using real dependencies:

- ✅ Catches integration bugs early
- ✅ Tests actual SQL queries and database constraints
- ✅ Verifies S3 operations work with real S3-compatible services
- ✅ Ensures encryption/decryption actually works
- ✅ Validates real error handling

## Setup

### 1. Start Test Infrastructure

```bash
# Start Postgres and S3 (MinIO) services
cd tools/dev-cluster
docker compose up -d postgres s3
```

### 2. Set Environment Variables

```bash
export TEST_DB_URL="postgres://postgres:password@localhost:5432/ove_test"
export TEST_S3_ENDPOINT="http://localhost:8333"
export TEST_S3_ACCESS_KEY="minioadmin"
export TEST_S3_SECRET_KEY="minioadmin"
```

Or create a `.env.test` file in the package directory.

### 3. Create Test Database

```bash
# Connect to Postgres
psql -h localhost -U postgres -d postgres

# Create test database
CREATE DATABASE ove_test;
```

### 4. Run Tests

```bash
cd packages/ove-storage
pnpm test
```

## Test Structure

Tests are structured to:

1. **Setup**: Connect to real services in `beforeAll`
2. **Cleanup**: Reset state between tests in `beforeEach`
3. **Teardown**: Clean up resources in `afterAll`

If services aren't available, tests gracefully skip with a warning.

## What Gets Tested

- ✅ **PostgresAdapter**: Real SQL queries, transactions, RLS policies
- ✅ **S3Adapter**: Real S3 operations with MinIO
- ✅ **TenantService**: Real database CRUD operations
- ✅ **TrustFrameworkRegistry**: Real framework validation
- ✅ **APIKeyService**: Real encryption/decryption with SecretBox

## Troubleshooting

### "Failed to connect to test database"
- Make sure Postgres is running: `docker compose -f tools/dev-cluster/docker-compose.yml ps postgres`
- Check connection string matches docker-compose settings

### "Failed to create test S3 bucket"
- Make sure MinIO is running: `docker compose -f tools/dev-cluster/docker-compose.yml ps s3`
- Check S3 endpoint is accessible: `curl http://localhost:8333/minio/health/live`

### Tests are slow
- That's expected! Real dependencies are slower than mocks
- Consider running tests in parallel: `pnpm test -- --threads`

## CI/CD

In CI, use test containers or dedicated test infrastructure:

```yaml
services:
  postgres:
    image: postgres:15
    environment:
      POSTGRES_DB: ove_test
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: password
  s3:
    image: minio/minio:latest
    environment:
      MINIO_ROOT_USER: minioadmin
      MINIO_ROOT_PASSWORD: minioadmin
```












