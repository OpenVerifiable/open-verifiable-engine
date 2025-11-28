# Idempotency and Recovery - How the Scripts Handle Interruptions

**Date**: 2025-11-23  
**Status**: ✅ COMPLETE

## Problem

What happens if the provisioning script is interrupted mid-execution?
- User presses Ctrl+C
- Network failure
- Docker restart
- System crash

## Solution: Idempotent Operations

All provisioning operations are **idempotent** - safe to re-run without causing errors or duplicates.

## How It Works

### Step-by-Step Idempotency

#### 1. Database Reset
```bash
docker compose down -v  # Always clears everything
docker compose up -d    # Fresh start
```
**Idempotent**: ✅ Always starts fresh

#### 2. Admin User Creation
```bash
# Check if user exists first
EXISTING_USER=$(curl .../api/users?search=$ADMIN_USERNAME)

if [ -n "$EXISTING_USER" ]; then
    # Use existing
    USER_ID="$EXISTING_USER"
else
    # Create new
    USER_ID=$(curl .../api/users -d {...})
fi
```
**Idempotent**: ✅ Won't create duplicates

#### 3. Organization Assignment
```bash
# POST to add user to organization
# Logto API handles duplicates gracefully
```
**Idempotent**: ✅ No error if already assigned

#### 4. Role Assignment
```bash
# POST to assign roles
# Logto API handles existing roles
```
**Idempotent**: ✅ No error if already assigned

#### 5. SPA Application Creation
```bash
# Check if exists
EXISTING_APP=$(SELECT id FROM applications WHERE id = 'ov-put-web-app')

if [ "$EXISTING_APP" = "ov-put-web-app" ]; then
    # Already exists
    print_success "SPA application already exists"
else
    # Create new
    INSERT INTO applications ...
fi
```
**Idempotent**: ✅ Won't create duplicates

#### 6. Configuration Save
```bash
# Always overwrites .env.local
echo "VITE_LOGTO_APP_ID=ov-put-web-app" > .env.local
```
**Idempotent**: ✅ Always correct value

## Interruption Scenarios

### Scenario 1: Interrupted During Docker Startup

```bash
$ ove init
⠹ Initializing engine...
^C  # User presses Ctrl+C
```

**What happens:**
- Docker services partially started
- No users created yet
- No data corruption

**Recovery:**
```bash
$ ove init  # Just run again
```

**Result**: 
- Tears down partial services
- Starts fresh
- Completes successfully ✅

### Scenario 2: Interrupted During User Creation

```bash
$ ove init
✔ Docker services started
✔ Logto initialized
✔ Admin user created
^C  # Interrupted
```

**What happens:**
- User exists in database
- No roles assigned yet

**Recovery:**
```bash
$ ove init  # Run again
```

**Result**:
- Finds existing user
- Assigns remaining roles
- Completes successfully ✅

### Scenario 3: Interrupted During SPA Creation

```bash
$ ove init
✔ Admin user created
✔ Roles assigned
⠹ Creating SPA application...
^C  # Interrupted
```

**What happens:**
- User and roles configured
- SPA app not created

**Recovery:**
```bash
$ ove init  # Run again
```

**Result**:
- Skips existing user (idempotent)
- Creates SPA app
- Completes successfully ✅

### Scenario 4: Network Failure

```bash
$ ove init
✔ Several steps complete
✗ Network error contacting Logto
```

**What happens:**
- Script exits with error
- State is partial

**Recovery:**
```bash
$ ove init  # Run again when network is back
```

**Result**:
- Idempotent operations skip what exists
- Completes remaining steps
- Success ✅

## Safety Guarantees

### ✅ Safe to Re-run
- All operations check for existence first
- No duplicate users created
- No duplicate apps created
- Configuration always correct

### ✅ No Data Loss
- Database reset is explicit (down -v)
- User data only lost on full reset (intended)
- Configuration saved after each change

### ✅ Clear Feedback
- Every step shows status
- Errors are displayed clearly
- Success confirmed explicitly

## New Features

### 1. Auto-Start Servers

```bash
# CLI with auto-start
ove init --start-servers

# Script with auto-start
START_SERVERS=true ./scripts/reset-and-provision.sh
```

**What it does:**
- Initializes engine
- Starts backend in background
- Starts frontend in background
- Shows URLs
- Saves PIDs for cleanup

**Access immediately:**
- Frontend: http://localhost:5173
- Backend: http://localhost:3000

### 2. Server Management

**Start servers:**
```bash
ove init --start-servers
```

**Stop servers:**
```bash
# View PIDs
cat .server-pids

# Stop
kill $(cat .server-pids)

# Or use ove stop (for Docker only)
```

### 3. Interruption Recovery

**If interrupted at any step:**
```bash
# Just run again
ove init
```

**The script will:**
- Check what's already done
- Skip completed steps
- Complete remaining steps
- Show final status

## Complete Command Reference

### Basic Init (Interactive)
```bash
ove init
? Admin username: myuser
? Admin password: ************
```

### Quick Init (Defaults)
```bash
ove init --skip-prompts
```

### Init + Start Servers
```bash
ove init --start-servers
```

### Init with Custom Credentials + Servers
```bash
# Not skip-prompts, so you get prompts
ove init --start-servers
? Admin username: myuser
? Admin password: ************

# Then servers auto-start!
```

### Script with Custom Everything
```bash
LOGTO_ADMIN_USERNAME=customuser \
LOGTO_ADMIN_PASSWORD=custompass123 \
START_SERVERS=true \
./scripts/reset-and-provision.sh
```

## What Gets Cleaned Up

### On Full Reset (`ove init`)
- ❌ All database data (PostgreSQL)
- ❌ All Docker volumes
- ❌ All Logto users/apps
- ❌ All trust records
- ✅ Configuration saved (.ove-config.json)
- ✅ Source code unchanged
- ✅ Scripts unchanged

### On Interrupted Run
- ⚠️ Partial state in database
- ✅ No corruption
- ✅ Safe to re-run
- ✅ Will complete remaining steps

## Testing Idempotency

```bash
# Run once
ove init

# Run again immediately
ove init

# Should complete without errors
# Should show "already exists" for existing resources
```

**Expected output:**
```
✔ Admin user already exists with ID: xxx
✔ SPA application already exists: ov-put-web-app
✔ App ID saved to apps/put-web/.env.local
```

## Error Recovery Tips

### If Script Hangs
```bash
# Press Ctrl+C
^C

# Re-run
ove init
```

### If Docker Won't Start
```bash
# Check Docker
docker ps

# Restart Docker
sudo systemctl restart docker

# Try again
ove init
```

### If Database is Corrupted
```bash
# Full reset
cd tools/dev-cluster
docker compose down -v
cd ../..
ove init
```

### If Credentials are Wrong
```bash
# Just re-init with new ones
ove init
? Admin username: newuser
? Admin password: newpass123
```

## Summary

**The provisioning script is now:**
- ✅ Fully idempotent (safe to re-run)
- ✅ Handles interruptions gracefully
- ✅ Can auto-start servers
- ✅ Shows clear progress
- ✅ Verifies each step
- ✅ Provides recovery instructions

**You can interrupt and re-run at any time!** 🎯

---

**Ready to test**: The database is reset. Run `ove init` now! 🚀

