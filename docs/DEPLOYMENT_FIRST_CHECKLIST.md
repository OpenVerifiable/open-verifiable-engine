# C2PA Deployment-First Checklist

**Purpose**: Get OVE deployed and working FIRST, then worry about C2PA submission  
**Philosophy**: Deploy → Test → Document → Submit

---

## Phase 1: Local Deployment (30 minutes)

### Step 1: Verify Build Works

```bash
cd /path/to/open-verifiable-engine
git checkout c2pa-minimal
pnpm install
pnpm build
```

**Expected**: ✅ All 5 packages build

### Step 2: Set Up Encrypted Keys

```bash
# Encrypt the example private key
C2PA_TEST_PASSWORD=your-secure-password tsx packages/ove-cli/src/encrypt-example-key.ts

# Verify encrypted key exists
ls -lh examples/private_key.encrypted.json
```

**Expected**: ✅ Encrypted key file created (472 bytes)

### Step 3: Start Server Locally

```bash
# Start with encrypted keys
C2PA_KEY_PASSWORD=your-secure-password npm run ove server
```

**Expected**: 
```
🚀 C2PA Minimal Server Running
📍 URL: http://localhost:3000
```

### Step 4: Test Signing

```bash
# In another terminal
curl -F "file=@examples/no-cred.png" http://localhost:3000/api/v1/sign -o /tmp/test-signed.png

# Check size increased (manifest added)
ls -lh /tmp/test-signed.png
```

**Expected**: File ~2.2MB (original 368KB + 1.8MB manifest)

### Step 5: Test Validation

```bash
curl -F "file=@/tmp/test-signed.png" http://localhost:3000/api/v1/validate
```

**Expected**: JSON with `"hasManifest": true, "signer": {"organization": "SSL.com"}`

**✅ If all 5 steps pass, your local deployment works!**

---

## Phase 2: Docker Deployment (1 hour)

### Step 1: Build Docker Image

```bash
docker build -t ove-c2pa:latest .
```

**Expected**: Multi-stage build completes (~2-3 minutes)

### Step 2: Start with Docker Compose (Minimal)

```bash
# Copy environment
cp env.example .env

# Edit .env
nano .env
# Set: C2PA_KEY_PASSWORD=your-secure-password

# Start
docker compose up -d

# Check logs
docker compose logs -f c2pa-server
```

**Expected**: Server starts, health check passes

### Step 3: Test Docker Deployment

```bash
# Health check
curl http://localhost:3000/health

# Sign via Docker
curl -F "file=@examples/no-cred.png" http://localhost:3000/api/v1/sign -o /tmp/docker-signed.png

# Validate
curl -F "file=@/tmp/docker-signed.png" http://localhost:3000/api/v1/validate
```

**Expected**: Same results as local deployment

**✅ If Docker works, you're ready for production deployment!**

---

## Phase 3: Production Deployment - OVHcloud (2 hours)

### Prerequisites

- [ ] OVHcloud account
- [ ] VM provisioned (s1-4: 4 vCPU, 4GB RAM)
- [ ] Domain name (optional, for TLS)
- [ ] SSH access to VM

### Step 1: Provision OVHcloud VM

**Via OVHcloud Console**:
1. Create Instance
2. Choose: s1-4 (General Purpose)
3. Region: GRA11 (or your preference)
4. OS: Ubuntu 22.04
5. SSH Key: Add your public key

**Result**: VM with IP address

### Step 2: Connect and Install Docker

```bash
# SSH to VM
ssh ubuntu@your-vm-ip

# Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER
newgrp docker

# Install Docker Compose
sudo apt-get update
sudo apt-get install docker-compose-plugin

# Verify
docker --version
docker compose version
```

### Step 3: Deploy Application

```bash
# Clone repository
git clone https://github.com/YourOrg/open-verifiable-engine.git
cd open-verifiable-engine
git checkout c2pa-minimal

# Copy SSL.com certificate and encrypted key to VM
# (scp from your local machine)
scp examples/certificate.pem ubuntu@your-vm-ip:~/open-verifiable-engine/examples/
scp examples/private_key.encrypted.json ubuntu@your-vm-ip:~/open-verifiable-engine/examples/

# Configure environment
cp env.example .env
nano .env
# Set: C2PA_KEY_PASSWORD=your-password

# Start
docker compose up -d --build

# Check
docker compose ps
docker compose logs c2pa-server
```

### Step 4: Configure Firewall

```bash
# Allow HTTPS
sudo ufw allow 443/tcp

# Allow HTTP (for Let's Encrypt)
sudo ufw allow 80/tcp

# Block direct access to 3000 (server behind Caddy)
sudo ufw deny 3000/tcp

# Enable firewall
sudo ufw enable
```

### Step 5: Test Deployment

```bash
# From your local machine
curl http://your-vm-ip:3000/health

# Or if using TLS
curl https://your-domain.com/health
```

**Expected**: Health check returns successfully

**✅ If production deployment works, you're operational!**

---

## What's NOT Required for Deployment

These are for C2PA submission, not deployment:

### ❌ Not Needed for Deployment
- Security Architecture Document (for C2PA submission only)
- Product Description (for C2PA submission only)
- TOE Description (for C2PA submission only)
- Functional Specification (for C2PA submission only)
- Demonstration assets package (for C2PA submission only)
- Expression of Interest form (C2PA portal)

### ✅ Needed for Deployment
- Working code (we have it)
- SSL.com certificate (we have example, need real for prod)
- Encrypted private key (we have it)
- Docker setup (we have it)
- Server that works (we have it)

---

## Deployment vs Conformance

### Deployment = Make it Work
**Goal**: Get C2PA signing/validation running  
**Time**: 1 day  
**Required**:
- Code
- Certificate
- Server
- Network

**You are HERE** ✅

### Conformance = Get on CPL
**Goal**: C2PA Conforming Products List entry  
**Time**: 3-4 weeks (after deployment)  
**Required**:
- Working deployment
- Security documentation
- Test results
- C2PA review

**You do this AFTER deployment works**

---

## Practical Next Steps

### For You (Right Now)

1. **Deploy Locally**: 
   ```bash
   C2PA_KEY_PASSWORD=c2pa-test-password npm run ove server
   # Test signing works
   ```

2. **Deploy to OVHcloud**:
   - Provision VM
   - Install Docker
   - Deploy with docker-compose
   - Test it works

3. **Use it for a while**:
   - Make sure it's stable
   - Test with real images
   - Verify SSL.com cert works
   - Check performance

4. **THEN do C2PA submission**:
   - Generate documentation
   - Fill manual sections
   - Package materials
   - Submit to C2PA

---

## Simplified Deployment Checklist

### Must Have
- [ ] OVE code built
- [ ] Encrypted private key
- [ ] SSL.com certificate  
- [ ] C2PA_KEY_PASSWORD set
- [ ] Server starts successfully
- [ ] Can sign images
- [ ] Can validate images

### Nice to Have (Later)
- [ ] Vault setup
- [ ] TLS with Caddy
- [ ] Monitoring
- [ ] Load balancer
- [ ] Multiple instances

### For C2PA (Much Later)
- [ ] Documentation generated
- [ ] Manual sections completed
- [ ] Evidence collected
- [ ] Submission packaged

---

## Decision Tree

**Are you ready to deploy?**
- ✅ Code builds
- ✅ Tests pass
- ✅ Have encrypted key
- ✅ Have certificate

→ **YES! Deploy now, submit to C2PA later**

**Are you ready for C2PA submission?**
- ✅ Deployed and working
- ⏳ Documentation complete
- ⏳ Used in production for a while
- ⏳ Ready for review

→ **Deploy first, then work on C2PA submission**

---

## TL;DR

**Focus on deployment FIRST**:
1. Get it running locally ✅
2. Deploy to OVHcloud
3. Test with real usage
4. THEN worry about C2PA submission

**C2PA submission is separate** - you can deploy and use OVE immediately without waiting for C2PA approval!

---

*Deployment-first approach: Ship it, use it, then get it certified*

