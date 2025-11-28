# End-to-End Integration Testing Guide

This guide walks through verifying that all services in the Open Verifiable Engine can communicate correctly.

## Prerequisites

- Docker & Docker Compose installed
- pnpm installed
- Node.js 20+ installed
- (Optional) `psql` for database testing
- (Optional) `aws-cli` for S3 bucket creation

## Quick Start

```bash
# Run automated checks
./scripts/e2e-test.sh
```

## Manual Verification Steps

### 1. Start the Infrastructure

```bash
# From repository root
pnpm cluster:up

# Verify services are running
docker ps
```

**Expected output**: 10+ containers running (postgres, caddy, seaweedfs services, logto, studio)

### 2. Verify Service Health

#### Postgres
```bash
# Test connection
PGPASSWORD=password psql -h localhost -U postgres -d originvault -c "SELECT 1;"

# Should return:
#  ?column? 
# ----------
#         1
```

#### SeaweedFS S3
```bash
# List buckets
curl http://localhost:8333

# Create uploads bucket (if needed)
# Using aws-cli:
aws --endpoint-url http://localhost:8333 \
    configure set aws_access_key_id minioadmin
aws --endpoint-url http://localhost:8333 \
    configure set aws_secret_access_key minioadmin
aws --endpoint-url http://localhost:8333 s3 mb s3://uploads
```

#### Logto
```bash
# Check Logto is running
curl http://localhost:3001

# Expected: HTML response or redirect
```

#### Cheqd Studio
```bash
# Check Studio health (may take 2-3 minutes to build/start)
curl http://localhost:3003/health || curl http://localhost:3003

# Expected: JSON response or 404 (confirms server is up)
```

#### Caddy
```bash
# Check Caddy admin
curl http://localhost:2019/config/ | jq '.apps.http.servers'

# Expected: JSON config with "public" and "internal" servers
```

### 3. Start the API Server

```bash
cd apps/server-cloud
pnpm dev

# In another terminal, test:
curl http://localhost:3000/health

# Expected:
# {"status":"ok","service":"ove-engine"}
```

### 4. Test Database Schema Initialization

The API server should auto-create the `trust_records` table on startup.

```bash
# Check table was created
PGPASSWORD=password psql -h localhost -U postgres -d originvault -c "\dt trust_records"

# Expected:
#             List of relations
#  Schema |     Name      | Type  |  Owner   
# --------+---------------+-------+----------
#  public | trust_records | table | postgres
```

### 5. Test API Endpoints

#### Swagger UI
```bash
# Open in browser
open http://localhost:3000/docs

# Or check JSON spec
curl http://localhost:3000/docs/json
```

#### Upload Test
```bash
# Create a test image
echo "test content" > test.txt

# Upload via API
curl -X POST http://localhost:3000/ingest \
  -F "file=@test.txt" \
  -H "x-entity-id: did:test:123"

# Expected response:
# {
#   "status": "success",
#   "hash": "9f86d081...",
#   "flags": [...],
#   "trustPoints": 5,
#   "vc": {...}
# }
```

#### Verification Test
```bash
# Use hash from upload response
curl http://localhost:3000/verify/9f86d081...

# Expected:
# {
#   "assetHash": "9f86d081...",
#   "entityId": "did:test:123",
#   "c2paPresent": false,
#   "metadata": {...},
#   "flags": [...],
#   "encrypted": true
# }
```

### 6. Start the Frontend

```bash
cd apps/put-web
pnpm dev

# Visit http://localhost:5173
```

### 7. Full UI Test Flow

1. **Open** http://localhost:5173
2. **Drag and drop** an image file
3. **Wait** for upload progress bar
4. **Verify** response shows:
   - Asset hash (SHA-256)
   - Risk flags (c2pa_missing, device_unverified)
   - Trust points (should be 5+)
5. **Click** "View Permalink" button
6. **Verify** `/verify/:hash` page loads with public metadata

### 8. Test Service Communication

#### API → Postgres
```bash
# Upload should create DB record
# Check via psql:
PGPASSWORD=password psql -h localhost -U postgres -d originvault \
  -c "SELECT hash, entity_id FROM trust_records LIMIT 5;"
```

#### API → SeaweedFS
```bash
# Check uploaded asset exists in S3
aws --endpoint-url http://localhost:8333 s3 ls s3://uploads/assets/

# Expected: List of SHA-256 hash filenames
```

#### API → Cheqd Studio (Optional)
```bash
# If using StudioSigner, test Studio API
curl -X POST http://localhost:3003/did/list \
  -H "Content-Type: application/json"

# May require authentication headers
```

## Troubleshooting

### Services Not Starting

```bash
# Check logs
docker compose -f tools/dev-cluster/docker-compose.yml logs -f

# Restart specific service
docker compose -f tools/dev-cluster/docker-compose.yml restart postgres
```

### Port Conflicts

```bash
# Check what's using ports
lsof -i :3000  # API
lsof -i :5432  # Postgres
lsof -i :8333  # S3

# Stop conflicting services or change ports in docker-compose.yml
```

### Database Connection Errors

```bash
# Verify Postgres is accepting connections
docker exec -it <postgres_container_id> psql -U postgres -d originvault

# Check connection string in server-cloud
# Should be: postgres://postgres:password@localhost:5432/originvault
```

### Caddy Routing Issues

```bash
# Reload Caddy config
docker compose -f tools/dev-cluster/docker-compose.yml restart caddy

# Check Caddy logs
docker compose -f tools/dev-cluster/docker-compose.yml logs caddy
```

## Integration Test Checklist

- [ ] All Docker containers running
- [ ] Postgres accepting connections
- [ ] SeaweedFS S3 API responding
- [ ] Logto UI accessible
- [ ] Caddy routing configured
- [ ] API server starts without errors
- [ ] Database table auto-created
- [ ] Frontend builds and serves
- [ ] Upload via API succeeds
- [ ] File stored in SeaweedFS
- [ ] TrustRecord saved in Postgres
- [ ] Verification endpoint returns data
- [ ] UI can upload files
- [ ] UI shows verification results
- [ ] Duplicate detection works
- [ ] Error handling works (>100MB, wrong MIME)

## Success Criteria

✅ **All services running**  
✅ **No errors in logs**  
✅ **API responds to requests**  
✅ **Database persists records**  
✅ **S3 stores files**  
✅ **UI can upload and verify**  
✅ **Swagger docs accessible**  

## Next Steps

Once integration tests pass, the engine is ready for:
- Development usage
- Testnet deployment (with StudioSigner)
- Epic 2 feature development


