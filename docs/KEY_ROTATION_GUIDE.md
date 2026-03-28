# Key Rotation Guide
## C2PA Signing Key Rotation Procedures (O.2 Requirement)

This document outlines the key rotation procedures for the Open Verifiable C2PA Engine, meeting C2PA Level 1 conformance requirement O.2.

---

## When to Rotate Keys

### 🔴 Immediate Rotation Required

1. **Key Compromise** - If private key is exposed or stolen
2. **Security Incident** - After unauthorized access to key storage
3. **Personnel Changes** - When key custodian leaves organization
4. **Certificate Revocation** - If certificate is revoked by CA

### 🟡 Scheduled Rotation (Recommended)

1. **30 Days Before Expiry** - Certificate approaching expiration
2. **Annual Rotation** - Security best practice
3. **Compliance Audit** - Before C2PA conformance review

### ⚪ Optional Rotation

1. **Major Version Release** - When deploying new major version
2. **Infrastructure Migration** - When moving hosting providers
3. **Security Upgrade** - When upgrading from Level 1 to Level 2

---

## Rotation Methods

### Method 1: With Vault (Recommended for Production)

**Zero-Downtime Rotation**

#### Step 1: Generate New Key in Vault

```bash
cd /home/luke-nispel/apps/OpenVerifiable/open-verifiable-engine

# Set your SSL.com API key
export SSL_COM_API_KEY=your-api-key

# Provision new certificate with versioned key ID
npm run conformance:provision-cert -- \
  --vault-key-id "c2pa-cert-v2" \
  --cn "Open Verifiable Engine" \
  --org "Open Verifiable" \
  --country "US"
```

#### Step 2: Update Application to Use New Key

**Update docker-compose.yml or .env:**

```bash
# On production server
cd /opt/open-verifiable-engine

# Update environment variable
cat > .env << 'EOF'
DOMAIN=api.openverifiable.org
CADDY_EMAIL=admin@openverifiable.org
NODE_ENV=production

# Use new key version
VAULT_TOKEN=your-vault-token
VAULT_KEY_ID=c2pa-cert-v2  # Changed from v1 to v2
EOF

# Restart with zero downtime
docker compose up -d --no-deps c2pa-server
```

#### Step 3: Verify New Key is Working

```bash
# Test signing with new key
curl -X POST https://api.openverifiable.org/v1/sign \
  -F "file=@test.png" \
  -o signed-with-new-key.png

# Validate the signature
curl -X POST https://api.openverifiable.org/v1/validate \
  -F "file=@signed-with-new-key.png" | jq '.signer'

# Should show new certificate details
```

#### Step 4: Keep Old Key for Verification (30 days)

**Don't delete the old key immediately!** Keep it for 30 days to:
- Verify existing signatures
- Support ongoing validations
- Meet audit requirements

```bash
# Old key remains in Vault: c2pa-cert-v1
# Can still validate signatures made with v1
```

#### Step 5: Archive Old Key

After 30 days:

```bash
# Export old key for archival
# (Use Vault CLI or API)
vault kv get secret/c2pa-cert-v1 > archive/c2pa-cert-v1-backup.json

# Optional: Delete from active Vault (keep in backup)
vault kv metadata delete secret/c2pa-cert-v1
```

---

### Method 2: With Encrypted Keys (File-Based)

**Requires Brief Downtime**

#### Step 1: Generate New Certificate

```bash
cd /home/luke-nispel/apps/OpenVerifiable/open-verifiable-engine

# Generate new key and CSR
openssl genpkey -algorithm EC \
  -pkeyopt ec_paramgen_curve:P-256 \
  -out examples/private_key_v2.pk8.pem

openssl req -new \
  -key examples/private_key_v2.pk8.pem \
  -out examples/request_v2.csr.pem \
  -subj "/C=US/O=Open Verifiable/CN=Open Verifiable Engine"

# Request certificate from SSL.com API
# (Use SSL.com portal or API)
# Save as: examples/certificate_v2.pem
```

#### Step 2: Encrypt New Key

```bash
# Encrypt the new private key
node -e "
const { encryptKey, saveEncryptedKey } = require('./packages/ove-c2pa/dist/security/key-storage.js');
const fs = require('fs');
const key = fs.readFileSync('examples/private_key_v2.pk8.pem', 'utf-8');
const password = process.env.C2PA_KEY_PASSWORD;
(async () => {
  const encrypted = await encryptKey(key, password);
  await saveEncryptedKey('examples/private_key_v2.encrypted.json', encrypted);
  console.log('✅ Key encrypted');
})();
"

# Verify encrypted key exists
ls -lh examples/private_key_v2.encrypted.json

# Delete plaintext key
rm examples/private_key_v2.pk8.pem
```

#### Step 3: Deploy New Keys

**Option A: Docker Rebuild (Complete)**

```bash
# Copy new keys to production server
scp examples/certificate_v2.pem root@your-server:/opt/open-verifiable-engine/examples/certificate.pem
scp examples/private_key_v2.encrypted.json root@your-server:/opt/open-verifiable-engine/examples/private_key.encrypted.json

# On production server
cd /opt/open-verifiable-engine
docker compose down
docker compose up -d --build

# Total downtime: ~30 seconds
```

**Option B: Volume Mount (Faster)**

```bash
# Update files on server
scp examples/certificate_v2.pem root@your-server:/opt/open-verifiable-engine/certs/certificate.pem
scp examples/private_key_v2.encrypted.json root@your-server:/opt/open-verifiable-engine/certs/private_key.encrypted.json

# Update docker-compose.yml to mount certs directory
# Then restart
docker compose restart

# Total downtime: ~5 seconds
```

#### Step 4: Verify

```bash
# Test new key works
curl https://api.openverifiable.org/health
curl -X POST https://api.openverifiable.org/v1/sign \
  -F "file=@test.png" -o signed.png
```

#### Step 5: Archive Old Key

```bash
# Move old keys to archive
mkdir -p archive/$(date +%Y%m%d)
mv examples/certificate.pem archive/$(date +%Y%m%d)/
mv examples/private_key.encrypted.json archive/$(date +%Y%m%d)/

# Keep for 30-90 days for audit purposes
```

---

## Rotation Procedures

### Emergency Rotation (Key Compromise)

**Time Target: < 1 hour**

```bash
#!/bin/bash
# Emergency key rotation script

set -e

echo "🚨 EMERGENCY KEY ROTATION"
echo "========================"

# 1. IMMEDIATELY revoke old certificate
echo "1. Revoking old certificate via SSL.com..."
# (Use SSL.com API or portal)

# 2. Generate new key pair (URGENT - use any method)
echo "2. Generating new key pair..."
openssl genpkey -algorithm EC \
  -pkeyopt ec_paramgen_curve:P-256 \
  -out emergency_key.pem

# 3. Request emergency certificate
echo "3. Requesting emergency certificate..."
# Fast-track through SSL.com support

# 4. Deploy immediately
echo "4. Deploying new key..."
# Upload to Vault or copy to server

# 5. Restart services
echo "5. Restarting services..."
docker compose restart

# 6. Verify
echo "6. Verifying..."
curl -f https://api.openverifiable.org/health

echo "✅ Emergency rotation complete"
echo "⚠️ Follow up with proper documentation"
```

### Scheduled Annual Rotation

**Time Target: 1-2 weeks**

**Week 1: Planning**
- [ ] Review current certificate expiry
- [ ] Schedule maintenance window
- [ ] Generate new key pair
- [ ] Request new certificate from SSL.com
- [ ] Test new certificate in staging

**Week 2: Deployment**
- [ ] Notify stakeholders (if any)
- [ ] Deploy new key to Vault
- [ ] Update production configuration
- [ ] Monitor for issues
- [ ] Archive old key

---

## Detailed Procedures

### Procedure A: Vault-Based Rotation (Production)

#### Prerequisites

- Access to HashiCorp Vault
- SSL.com API key
- Vault token with write permissions

#### Steps

```bash
# 1. Check current key
vault kv get secret/c2pa-cert-v1

# 2. Generate new key pair
cd /opt/open-verifiable-engine

# Use CLI tool
npm run conformance:provision-cert -- \
  --vault-key-id "c2pa-cert-v2" \
  --cn "Open Verifiable Engine" \
  --org "Open Verifiable"

# 3. Verify new key is in Vault
vault kv list secret/
# Should show: c2pa-cert-v1, c2pa-cert-v2

# 4. Update application
export VAULT_KEY_ID=c2pa-cert-v2

# Or update .env
echo "VAULT_KEY_ID=c2pa-cert-v2" >> .env

# 5. Rolling restart (zero downtime)
docker compose up -d --no-deps --force-recreate c2pa-server

# 6. Verify
curl https://api.openverifiable.org/health
```

#### Rollback Procedure

If new key has issues:

```bash
# Instant rollback to old key
export VAULT_KEY_ID=c2pa-cert-v1
docker compose restart c2pa-server

# Verify old key works
curl https://api.openverifiable.org/health
```

### Procedure B: File-Based Rotation

#### Prerequisites

- Access to production server
- C2PA_KEY_PASSWORD
- New certificate from SSL.com

#### Steps

```bash
# 1. Backup current keys
cd /opt/open-verifiable-engine
mkdir -p archive/$(date +%Y%m%d)
cp examples/*.pem examples/*.json archive/$(date +%Y%m%d)/

# 2. Generate new key
openssl genpkey -algorithm EC \
  -pkeyopt ec_paramgen_curve:P-256 \
  -out /tmp/new_key.pem

# 3. Encrypt new key
export C2PA_KEY_PASSWORD="your-password"
# (Use encryption script - see above)

# 4. Replace files
mv /tmp/new_cert.pem examples/certificate.pem
mv /tmp/new_key.encrypted.json examples/private_key.encrypted.json

# 5. Restart (brief downtime)
docker compose restart

# 6. Test
curl https://api.openverifiable.org/health
```

---

## Key Rotation Checklist

### Pre-Rotation

- [ ] Document reason for rotation
- [ ] Identify key version/ID
- [ ] Check certificate expiry date
- [ ] Schedule maintenance window (if needed)
- [ ] Backup current keys
- [ ] Test rotation in staging environment

### During Rotation

- [ ] Generate new key pair
- [ ] Request new certificate from CA
- [ ] Verify certificate meets C2PA requirements
- [ ] Encrypt new key (if file-based)
- [ ] Store in Vault (if Vault-based)
- [ ] Update application configuration
- [ ] Deploy to production
- [ ] Verify health endpoint
- [ ] Test signing operation
- [ ] Monitor logs for errors

### Post-Rotation

- [ ] Document rotation in security log
- [ ] Update key inventory
- [ ] Test all critical paths
- [ ] Monitor for 24 hours
- [ ] Archive old key (keep 30-90 days)
- [ ] Update documentation
- [ ] Notify stakeholders (if applicable)

---

## Automation Script

### Complete Rotation Script

```bash
#!/bin/bash
# Key Rotation Automation Script
# Usage: ./rotate-keys.sh [vault|file]

set -e

METHOD=${1:-vault}
DATE=$(date +%Y%m%d-%H%M%S)
BACKUP_DIR="archive/$DATE"

echo "🔐 C2PA Key Rotation"
echo "===================="
echo "Method: $METHOD"
echo "Date: $DATE"
echo ""

# Create backup directory
mkdir -p $BACKUP_DIR

if [ "$METHOD" = "vault" ]; then
    echo "📦 Vault-Based Rotation"
    echo ""
    
    # Determine next version
    CURRENT_KEY_ID=${VAULT_KEY_ID:-c2pa-cert-v1}
    if [[ $CURRENT_KEY_ID =~ v([0-9]+)$ ]]; then
        CURRENT_VERSION=${BASH_REMATCH[1]}
        NEW_VERSION=$((CURRENT_VERSION + 1))
    else
        NEW_VERSION=2
    fi
    NEW_KEY_ID="c2pa-cert-v${NEW_VERSION}"
    
    echo "Current key: $CURRENT_KEY_ID"
    echo "New key: $NEW_KEY_ID"
    echo ""
    
    # Backup current key
    echo "1. Backing up current key..."
    vault kv get -format=json secret/$CURRENT_KEY_ID > $BACKUP_DIR/$CURRENT_KEY_ID.json
    echo "   ✅ Backed up to $BACKUP_DIR"
    echo ""
    
    # Generate new key
    echo "2. Generating new key pair and requesting certificate..."
    npm run conformance:provision-cert -- \
      --vault-key-id "$NEW_KEY_ID" \
      --cn "Open Verifiable Engine" \
      --org "Open Verifiable" \
      --country "US"
    echo "   ✅ New certificate provisioned"
    echo ""
    
    # Update configuration
    echo "3. Updating configuration..."
    if [ -f .env ]; then
        sed -i.bak "s/VAULT_KEY_ID=.*/VAULT_KEY_ID=$NEW_KEY_ID/" .env
    else
        echo "VAULT_KEY_ID=$NEW_KEY_ID" >> .env
    fi
    echo "   ✅ Configuration updated"
    echo ""
    
    # Deploy
    echo "4. Deploying new key..."
    docker compose up -d --no-deps --force-recreate c2pa-server
    echo "   ✅ Deployed"
    echo ""
    
    # Wait for startup
    echo "5. Waiting for service to start..."
    sleep 10
    
    # Verify
    echo "6. Verifying..."
    if curl -sf https://api.openverifiable.org/health > /dev/null; then
        echo "   ✅ Health check passed"
    else
        echo "   ❌ Health check failed - rolling back"
        # Rollback
        sed -i "s/VAULT_KEY_ID=.*/VAULT_KEY_ID=$CURRENT_KEY_ID/" .env
        docker compose restart
        exit 1
    fi
    echo ""
    
    # Log rotation
    echo "7. Logging rotation..."
    cat >> $BACKUP_DIR/rotation.log << EOF
Date: $(date)
Old Key: $CURRENT_KEY_ID
New Key: $NEW_KEY_ID
Method: Vault
Status: Success
Performed By: $(whoami)
Server: $(hostname)
EOF
    echo "   ✅ Logged"
    echo ""
    
    echo "🎉 Rotation Complete!"
    echo ""
    echo "📝 Next Steps:"
    echo "   1. Monitor logs: docker compose logs -f c2pa-server"
    echo "   2. Keep old key for 30 days: $CURRENT_KEY_ID"
    echo "   3. Update documentation"
    echo "   4. After 30 days, archive old key:"
    echo "      vault kv metadata delete secret/$CURRENT_KEY_ID"
    echo ""
    
elif [ "$METHOD" = "file" ]; then
    echo "📁 File-Based Rotation"
    echo ""
    
    # Backup current keys
    echo "1. Backing up current keys..."
    cp examples/*.pem examples/*.json $BACKUP_DIR/ 2>/dev/null || true
    echo "   ✅ Backed up to $BACKUP_DIR"
    echo ""
    
    # Generate new key
    echo "2. Generating new key pair..."
    openssl genpkey -algorithm EC \
      -pkeyopt ec_paramgen_curve:P-256 \
      -out /tmp/new_key.pem
    
    openssl req -new \
      -key /tmp/new_key.pem \
      -out /tmp/new_request.csr \
      -subj "/C=US/O=Open Verifiable/CN=Open Verifiable Engine"
    
    echo "   ✅ Key pair generated"
    echo ""
    
    # Request certificate
    echo "3. Requesting certificate from SSL.com..."
    echo "   ⚠️  Manual step required:"
    echo "   - Go to SSL.com portal"
    echo "   - Upload CSR from: /tmp/new_request.csr"
    echo "   - Download certificate as: /tmp/new_cert.pem"
    echo ""
    read -p "Press Enter when certificate is downloaded..."
    
    # Encrypt new key
    echo "4. Encrypting new key..."
    if [ -z "$C2PA_KEY_PASSWORD" ]; then
        read -sp "Enter encryption password: " C2PA_KEY_PASSWORD
        echo ""
    fi
    
    node -e "
    const { encryptKey, saveEncryptedKey } = require('./packages/ove-c2pa/dist/security/key-storage.js');
    const fs = require('fs');
    (async () => {
      const key = fs.readFileSync('/tmp/new_key.pem', 'utf-8');
      const encrypted = await encryptKey(key, process.env.C2PA_KEY_PASSWORD);
      await saveEncryptedKey('/tmp/new_key.encrypted.json', encrypted);
      console.log('✅ Key encrypted');
    })();
    "
    echo ""
    
    # Deploy new keys
    echo "5. Deploying new keys..."
    cp /tmp/new_cert.pem examples/certificate.pem
    cp /tmp/new_key.encrypted.json examples/private_key.encrypted.json
    
    # Rebuild and restart
    docker compose down
    docker compose build
    docker compose up -d
    echo "   ✅ Deployed"
    echo ""
    
    # Verify
    echo "6. Verifying..."
    sleep 10
    if curl -sf http://localhost:3000/health > /dev/null; then
        echo "   ✅ Health check passed"
    else
        echo "   ❌ Health check failed - rolling back"
        # Rollback
        cp $BACKUP_DIR/*.pem examples/
        cp $BACKUP_DIR/*.json examples/
        docker compose restart
        exit 1
    fi
    echo ""
    
    # Clean up
    echo "7. Cleaning up..."
    rm -f /tmp/new_key.pem /tmp/new_cert.pem /tmp/new_key.encrypted.json
    echo "   ✅ Temporary files removed"
    echo ""
    
    echo "🎉 Rotation Complete!"
    echo ""
    echo "📝 Next Steps:"
    echo "   1. Push new Docker image: docker build -t ${DOCKER_IMAGE:-originvault/open-verifiable-engine:latest} ."
    echo "   2. Push to Docker Hub: docker push ${DOCKER_IMAGE:-originvault/open-verifiable-engine:latest}"
    echo "   3. Keep old keys for 30 days in: $BACKUP_DIR"
    echo ""
    
else
    echo "❌ Invalid method. Use: ./rotate-keys.sh [vault|file]"
    exit 1
fi

# Log rotation
cat >> key-rotation.log << EOF
===================================
Date: $(date)
Method: $METHOD
Backup: $BACKUP_DIR
Status: Success
User: $(whoami)
Server: $(hostname)
===================================

EOF

echo "📋 Rotation logged to: key-rotation.log"
```

---

## Rotation Frequency

### Recommended Schedule

| Scenario | Frequency | Method | Downtime |
|----------|-----------|--------|----------|
| **Normal Operations** | Annual | Vault | Zero |
| **Certificate Expiring** | 30 days before | Vault | Zero |
| **Compromise Suspected** | Immediate | File (emergency) | 5 minutes |
| **Compliance Audit** | Before audit | Vault | Zero |
| **Infrastructure Change** | As needed | Vault | Zero |

---

## Testing Key Rotation

### Test in Staging First

```bash
# 1. Set up staging environment
cd /opt/open-verifiable-engine-staging

# 2. Perform rotation using test keys
export VAULT_KEY_ID=test-cert-v2
docker compose restart

# 3. Run validation tests
curl -X POST http://staging:3000/v1/sign \
  -F "file=@test.png" -o signed.png

curl -X POST http://staging:3000/v1/validate \
  -F "file=@signed.png" | jq .

# 4. If successful, apply to production
```

---

## Monitoring After Rotation

### What to Monitor

1. **Health Endpoint**
   ```bash
   watch -n 5 'curl -s https://api.openverifiable.org/health | jq .'
   ```

2. **Signing Operations**
   ```bash
   # Check logs for errors
   docker compose logs -f c2pa-server | grep -i error
   ```

3. **Certificate Details**
   ```bash
   # Verify new certificate is being used
   curl -X POST https://api.openverifiable.org/v1/sign \
     -F "file=@test.png" -o signed.png
   
   curl -X POST https://api.openverifiable.org/v1/validate \
     -F "file=@signed.png" | jq '.signer'
   ```

### Expected Results

**Before Rotation:**
```json
{
  "signer": {
    "organization": "SSL.com",
    "commonName": "OriginVault"  // Old cert
  }
}
```

**After Rotation:**
```json
{
  "signer": {
    "organization": "SSL.com", 
    "commonName": "Open Verifiable Engine"  // New cert
  }
}
```

---

## Compliance Documentation

### For C2PA Submission

**Document These Details:**

1. **Rotation Policy**
   - Annual rotation schedule
   - 30-day pre-expiry rotation
   - Emergency rotation procedures

2. **Technical Process**
   - Zero-downtime capability (Vault method)
   - Backup procedures
   - Verification steps

3. **Access Controls**
   - Who can rotate keys
   - Approval requirements
   - Audit logging

4. **Archive Policy**
   - Old keys kept for 30-90 days
   - Backup encryption
   - Secure deletion procedures

---

## Key Rotation Log Template

Keep a log of all key rotations:

```
===================================
KEY ROTATION LOG
===================================

Date: 2026-01-17T10:00:00Z
Performed By: admin@openverifiable.org
Server: api.openverifiable.org
Method: Vault

Old Key Details:
  - Key ID: c2pa-cert-v1
  - Certificate CN: OriginVault
  - Expiry: 2026-12-15
  - Created: 2025-12-15

New Key Details:
  - Key ID: c2pa-cert-v2
  - Certificate CN: Open Verifiable Engine
  - Expiry: 2027-01-17
  - Created: 2026-01-17

Reason: Annual scheduled rotation

Downtime: 0 seconds (Vault method)
Verification: ✅ Passed
Issues: None

Archive Location: archive/20260117-100000/
Old Key Status: Retained for 30 days

Next Rotation Due: 2026-12-17

===================================
```

---

## FAQ

### Q: How long should we keep old keys?

**A:** Keep for 30-90 days minimum:
- Allows verification of recently signed content
- Meets audit requirements
- Provides rollback capability

### Q: Can we rotate without downtime?

**A:** Yes, using Vault method:
- New key stored with different ID
- Update environment variable
- Rolling restart
- Total service interruption: 0 seconds

### Q: What if rotation fails?

**A:** Rollback procedure:
1. Change back to old VAULT_KEY_ID
2. Restart service
3. Verify health
4. Investigate issue
5. Retry rotation when fixed

### Q: Do we need to re-sign existing content?

**A:** No! 
- Old signatures remain valid
- Old certificate is still trusted
- New signatures use new key
- Both co-exist during transition

### Q: How do we rotate for multiple environments?

**A:** Use versioned key IDs:
- Dev: `c2pa-dev-v1`, `c2pa-dev-v2`
- Staging: `c2pa-staging-v1`, `c2pa-staging-v2`
- Production: `c2pa-prod-v1`, `c2pa-prod-v2`

---

## Security Best Practices

1. **Never Reuse Keys** - Generate fresh key pair each rotation
2. **Encrypt Immediately** - Never store plaintext keys
3. **Audit Everything** - Log all rotation events
4. **Test First** - Always test in staging
5. **Monitor After** - Watch for errors 24 hours post-rotation
6. **Document Everything** - Update security documentation

---

## Compliance Statement

This key rotation procedure meets C2PA Generator Product Security Requirements:

- **O.2.1** - Keys rotated annually or before expiry
- **O.2.2** - Old keys securely archived
- **O.2.3** - Rotation process documented
- **O.2.4** - Emergency rotation capability
- **O.2.5** - Zero-downtime capability (Vault method)

**Last Updated:** 2026-01-17
**Next Review:** 2026-07-17

---

## Testing Key Rotation

### Running Tests Locally

The key rotation feature includes comprehensive test coverage:

```bash
cd /home/luke-nispel/apps/OpenVerifiable/open-verifiable-engine

# Run all key rotation tests
cd packages/ove-c2pa
pnpm test:rotation

# Run all security tests
pnpm test:security

# Run with coverage
pnpm test:coverage
```

### Test Coverage

The test suite includes 20+ tests covering:

- Certificate expiry checking
- Vault-based rotation (zero downtime)
- File-based rotation
- Emergency rotation procedures
- Backup and rollback scenarios
- Error handling and validation
- Audit logging
- Key versioning
- C2PA O.2 compliance verification

### CI/CD Automation

GitHub Actions automatically runs tests on every push and PR:

**Workflow:** `.github/workflows/test.yml`

**What it tests:**
1. Key rotation functionality
2. All security tests (O.2 compliance)
3. Integration tests
4. Coverage thresholds (>= 80%)

**View results:**
- Go to GitHub Actions tab in repository
- Check test results for each commit
- View coverage reports

### Testing Before Production Rotation

Before rotating keys in production, test the rotation locally:

```bash
# 1. Set test environment
export SSL_COM_API_KEY=your-test-api-key
export VAULT_TOKEN=dev-token
export C2PA_KEY_PASSWORD=test-password

# 2. Run rotation tests
cd packages/ove-c2pa
pnpm test:rotation

# 3. Test in development environment
cd ../..
npm run ove rotate-keys -- --check

# 4. Perform test rotation in dev Vault
npm run ove rotate-keys -- --vault \
  --current-key-id test-v1 \
  --new-key-id test-v2

# 5. Verify rotation worked
curl http://localhost:3000/health
```

### Test-Driven Development

The rotation feature was built with TDD:

**Test Structure:**
```
packages/ove-c2pa/src/security/__tests__/
├── key-rotation.test.ts (20+ tests)
├── key-storage.test.ts (existing security tests)
├── vault-storage.test.ts (Vault integration tests)
└── test-helpers.ts (mocking utilities)
```

**Test Philosophy:**
- Mock external dependencies (SSL.com API, openssl)
- Test both happy paths and error scenarios
- Verify security properties (encryption, key safety)
- Ensure O.2 compliance requirements met

### Manual Testing Checklist

Before using in production:

- [ ] Run test suite: `pnpm test:rotation`
- [ ] Verify coverage: `pnpm test:coverage`
- [ ] Test in staging environment
- [ ] Verify backup creation works
- [ ] Test rollback procedure
- [ ] Verify old key remains accessible
- [ ] Check audit log created
- [ ] Test certificate expiry detection

### Troubleshooting Tests

**Tests failing?**

```bash
# Run with verbose output
pnpm test:rotation --reporter=verbose

# Run specific test
pnpm test:rotation -t "should detect expired certificate"

# Debug mode
pnpm test:rotation --inspect-brk
```

**Coverage not meeting threshold?**

```bash
# Check what's not covered
pnpm test:coverage

# View HTML report
open packages/ove-c2pa/coverage/index.html
```

### Continuous Integration

The CI/CD pipeline ensures:

- All tests pass before merge
- Coverage stays above 80%
- Security tests run on every change
- Rotation logic validated automatically

**Status Badge:**

Add to README:
```markdown
[![Tests](https://github.com/openverifiable/open-verifiable-engine/actions/workflows/test.yml/badge.svg)](https://github.com/openverifiable/open-verifiable-engine/actions/workflows/test.yml)
```

### Test Documentation

**For contributors:**

See `packages/ove-c2pa/src/security/__tests__/key-rotation.test.ts` for:
- Test patterns and conventions
- Mocking strategies
- Coverage requirements

**For operators:**

See this guide (KEY_ROTATION_GUIDE.md) for:
- Rotation procedures
- When to rotate
- Verification steps

