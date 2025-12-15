#!/bin/bash

# Reset and Provision Script for Open Verifiable Engine
# This script clears the database and provisions Logto with an admin account

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ENGINE_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
COMPOSE_DIR="$ENGINE_ROOT/tools/dev-cluster"
LOGTO_BASE_URL="${LOGTO_BASE_URL:-http://localhost:3002}"
ADMIN_USERNAME="${LOGTO_ADMIN_USERNAME:-admin}"
ADMIN_PASSWORD="${LOGTO_ADMIN_PASSWORD:-admin123}"
START_SERVERS="${START_SERVERS:-false}"
STATE_FILE="$ENGINE_ROOT/.provision-state"

# Cleanup state file on successful exit
trap 'rm -f "$STATE_FILE"' EXIT

# Functions
print_step() {
    echo -e "${BLUE}==>${NC} $1"
}

print_success() {
    echo -e "${GREEN}✓${NC} $1"
}

print_error() {
    echo -e "${RED}✗${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

wait_for_service() {
    local url=$1
    local max_attempts=${2:-30}
    local attempt=1
    
    print_step "Waiting for service at $url..."
    
    while [ $attempt -le $max_attempts ]; do
        if curl -s -f "$url" > /dev/null 2>&1; then
            print_success "Service is ready!"
            return 0
        fi
        echo -n "."
        sleep 2
        attempt=$((attempt + 1))
    done
    
    print_error "Service did not become ready in time"
    return 1
}

# Main script
echo -e "${GREEN}╔════════════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║  Open Verifiable Engine - Reset and Provision Script         ║${NC}"
echo -e "${GREEN}╚════════════════════════════════════════════════════════════════╝${NC}"
echo ""

# Step 1: Stop services and remove volumes
print_step "Stopping services and removing volumes..."
echo -e "${BLUE}  → Stopping running containers...${NC}"
cd "$COMPOSE_DIR"
docker compose down -v 2>&1 | grep -E "(Stopping|Stopped|Removing|Removed)" | sed 's/^/    /'

# Explicitly clean up local artifacts
echo -e "${BLUE}  → Cleaning up local artifacts...${NC}"
rm -f "$ENGINE_ROOT/apps/put-web/.env.local"
rm -f "$ENGINE_ROOT/.provision-state"

print_success "Services stopped and volumes removed"
echo ""

# Step 2: Start services
print_step "Starting services with fresh databases..."
echo -e "${BLUE}  → Creating network and volumes...${NC}"
  # Start core infrastructure
  docker compose up -d postgres garage vault logto studio studio-node 2>&1 | grep -E "(Creating|Created|Starting|Started)" | sed 's/^/    /' || true
  
  # Wait for Vault to be ready, then run vault-init and garage-init ONCE
  echo "  → Running vault-init (one-time Vault setup)..."
  docker compose up -d vault-init 2>&1 | grep -E "(Creating|Created|Starting|Started)" | sed 's/^/    /' || true
  docker compose wait vault-init 2>&1 | sed 's/^/    /' || true
  
  echo "  → Running garage-init (one-time S3 setup)..."
  docker compose up -d garage-init 2>&1 | grep -E "(Creating|Created|Starting|Started)" | sed 's/^/    /' || true
  docker compose wait garage-init 2>&1 | sed 's/^/    /' || true
print_success "Services started"
echo ""

# Step 3: Wait for PostgreSQL
print_step "Waiting for PostgreSQL to be healthy..."
echo -e "${BLUE}  → Checking database connection...${NC}"
sleep 5
waited=0
while ! docker compose exec -T postgres pg_isready -U postgres > /dev/null 2>&1; do
    echo -e "${BLUE}    Waiting for PostgreSQL... (${waited}s)${NC}"
    sleep 2
    waited=$((waited + 2))
    if [ $waited -gt 30 ]; then
        print_error "PostgreSQL did not become healthy"
        exit 1
    fi
done
print_success "PostgreSQL is ready"
echo ""

# Step 4: Wait for Logto to initialize
print_step "Waiting for Logto to initialize (this may take 20-30 seconds)..."
echo -e "${BLUE}  → Logto is seeding database...${NC}"
sleep 15

# Check logs for seed completion
max_wait=60
waited=0
while [ $waited -lt $max_wait ]; do
    if docker compose logs logto 2>&1 | grep -q "Admin app is running"; then
        print_success "Logto initialized successfully"
        break
    fi
    echo -e "${BLUE}    Still initializing... (${waited}s / ${max_wait}s)${NC}"
    sleep 2
    waited=$((waited + 2))
done

if [ $waited -ge $max_wait ]; then
    print_error "Logto did not initialize in time"
    echo "Check logs with: cd $COMPOSE_DIR && docker compose logs logto"
    exit 1
fi
echo ""

# Step 5: Configure Logto (Create Applications & Webhook) via logto-init
print_step "Configuring Logto Applications & Webhook..."
echo -e "${BLUE}  → Running logto-init service...${NC}"

# Pass environment variables to the logto-init container
# This ensures that Stripe/SendGrid keys are passed through
# NOTE: Use --no-deps to prevent restarting garage-init (which should only run once)
docker compose up --no-deps -d logto-init

# Stream logs from logto-init in real-time while waiting for it to complete
echo -e "${BLUE}  → Streaming logto-init logs (this may take 30-60 seconds)...${NC}"
echo ""

# Start following logs in the background and capture the PID
(docker compose logs -f logto-init 2>&1 | sed 's/^/    /' &)
LOG_PID=$!

# Wait for logto-init to finish
max_wait=120
waited=0
exit_code=""

while [ $waited -lt $max_wait ]; do
    # Check if the container is still running
    running_containers=$(docker compose ps -q logto-init 2>/dev/null || echo "")
    
    if [ -z "$running_containers" ]; then
        # Container is not running - check exit code
        exit_code=$(docker compose ps -a logto-init --format '{{.ExitCode}}' 2>/dev/null | head -n1 || echo "")
        
        if [ -n "$exit_code" ] && [ "$exit_code" != "<no value>" ]; then
            # Container has finished - stop log streaming
            kill $LOG_PID 2>/dev/null || true
            wait $LOG_PID 2>/dev/null || true
            
            if [ "$exit_code" = "0" ]; then
                echo ""
                print_success "Logto configuration completed successfully"
                break
            else
                echo ""
                print_error "Logto configuration failed with exit code: $exit_code"
                exit 1
            fi
        fi
    fi
    
    sleep 1
    waited=$((waited + 1))
done

# Clean up log streaming if still running
kill $LOG_PID 2>/dev/null || true
wait $LOG_PID 2>/dev/null || true

if [ $waited -ge $max_wait ]; then
    echo ""
    print_error "logto-init did not complete in time"
    echo -e "${BLUE}  → Current status:${NC}"
    docker compose ps logto-init
    echo -e "${BLUE}  → Recent logs:${NC}"
    docker compose logs logto-init | tail -n 50
    print_warning "Check logs above to see what happened"
fi
echo ""

# Step 6: Restart Studio to load new config
print_step "Restarting Studio to load configuration..."
docker compose restart studio
print_success "Studio restarted"
echo ""

# Step 6.5: Run Studio database migrations and handle MigrateData failure
print_step "Running Studio database migrations..."
echo -e "${BLUE}  → Waiting for Studio to be ready...${NC}"
sleep 5

# Wait for Studio to be healthy
waited=0
max_wait=30
while [ $waited -lt $max_wait ]; do
    if docker compose exec -T studio sh -c "curl -s http://localhost:3000/health > /dev/null 2>&1" 2>/dev/null; then
        break
    fi
    echo -e "${BLUE}    Waiting for Studio... (${waited}s)${NC}"
    sleep 2
    waited=$((waited + 2))
done

if [ $waited -ge $max_wait ]; then
    print_warning "Studio may not be fully ready, continuing anyway..."
fi

# Check if tables already exist (migrations may have run but MigrateData failed)
TABLES_EXIST=$(docker compose exec -T postgres bash -c "PGPASSWORD=password psql -U postgres -d originvault -tAc \"SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('user', 'customer', 'role');\" 2>/dev/null" | tr -d ' ' || echo "0")

# Attempt to run migrations
echo -e "${BLUE}  → Running migrations...${NC}"
MIGRATION_OUTPUT=$(docker compose exec -T studio sh -c "cd /home/node/app && npm run migrate" 2>&1 || true)

# Check if MigrateData migration failed due to default role issue
if echo "$MIGRATION_OUTPUT" | grep -q "Failed to set up default role"; then
    print_warning "MigrateData migration failed due to existing default role"
    echo -e "${BLUE}  → Fixing default role...${NC}"
    
    # Get LOGTO_DEFAULT_ROLE_ID from environment or Vault
    LOGTO_DEFAULT_ROLE_ID="${LOGTO_DEFAULT_ROLE_ID:-}"
    if [ -z "$LOGTO_DEFAULT_ROLE_ID" ]; then
        # Try to get from Vault (correct path: kv/ove/config/public, field: LOGTO_DEFAULT_ROLE_ID)
        LOGTO_DEFAULT_ROLE_ID=$(docker compose exec -T vault vault kv get -field=LOGTO_DEFAULT_ROLE_ID kv/ove/config/public 2>/dev/null || echo "")
    fi
    
    # First, check if the role table exists (migrations might have rolled back)
    ROLE_TABLE_EXISTS=$(docker compose exec -T postgres bash -c "PGPASSWORD=password psql -U postgres -d originvault -tAc \"SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'role';\" 2>/dev/null" | tr -d ' ' || echo "0")
    
    if [ "$ROLE_TABLE_EXISTS" = "0" ]; then
        echo -e "${YELLOW}  → Role table does not exist yet (migrations may have rolled back)${NC}"
        echo -e "${YELLOW}  → Will retry after migrations complete${NC}"
        # Store the role ID for later use
        if [ -z "$LOGTO_DEFAULT_ROLE_ID" ]; then
            COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-${COMPOSE_DIR##*/}}"
            VOLUME_NAME="${COMPOSE_PROJECT_NAME}_logto_config"
            LOGTO_DEFAULT_ROLE_ID=$(docker run --rm -v "$VOLUME_NAME:/shared" alpine sh -c "grep '^LOGTO_DEFAULT_ROLE_ID=' /shared/.env.logto 2>/dev/null | cut -d= -f2 | tr -d '\"'" 2>/dev/null || echo "")
            if [ -z "$LOGTO_DEFAULT_ROLE_ID" ] || [ "$LOGTO_DEFAULT_ROLE_ID" = "null" ] || [ "$LOGTO_DEFAULT_ROLE_ID" = "" ]; then
                LOGTO_DEFAULT_ROLE_ID=$(docker compose exec -T vault vault kv get -field=LOGTO_DEFAULT_ROLE_ID kv/ove/config/public 2>/dev/null || echo "")
            fi
        fi
        if [ -n "$LOGTO_DEFAULT_ROLE_ID" ] && [ "$LOGTO_DEFAULT_ROLE_ID" != "null" ] && [ "$LOGTO_DEFAULT_ROLE_ID" != "" ]; then
            echo -e "${BLUE}  → Found LOGTO_DEFAULT_ROLE_ID: $LOGTO_DEFAULT_ROLE_ID (will apply after table exists)${NC}"
        fi
    else
        # Table exists, proceed with role check/update
        ROLE_EXISTS=$(docker compose exec -T postgres bash -c "PGPASSWORD=password psql -U postgres -d originvault -tAc \"SELECT COUNT(*) FROM role WHERE name = 'default';\" 2>/dev/null" | tr -d ' ' || echo "0")
        
        if [ "$ROLE_EXISTS" = "0" ]; then
            echo -e "${BLUE}  → Default role does not exist, creating it...${NC}"
            if [ -n "$LOGTO_DEFAULT_ROLE_ID" ]; then
                docker compose exec -T postgres bash -c "PGPASSWORD=password psql -U postgres -d originvault -c \"INSERT INTO role (\\\"roleTypeId\\\", name, \\\"logToRoleIds\\\") VALUES (gen_random_uuid(), 'default', '{\\\"$LOGTO_DEFAULT_ROLE_ID\\\"}'::text[]) ON CONFLICT DO NOTHING;\" 2>&1" | grep -v "INSERT" | grep -v "^$" || true
                print_success "Default role created with LOGTO_DEFAULT_ROLE_ID"
            else
                docker compose exec -T postgres bash -c "PGPASSWORD=password psql -U postgres -d originvault -c \"INSERT INTO role (\\\"roleTypeId\\\", name, \\\"logToRoleIds\\\") VALUES (gen_random_uuid(), 'default', '{}'::text[]) ON CONFLICT DO NOTHING;\" 2>&1" | grep -v "INSERT" | grep -v "^$" || true
                print_success "Default role created (without LOGTO_DEFAULT_ROLE_ID)"
            fi
        elif [ -n "$LOGTO_DEFAULT_ROLE_ID" ]; then
            # Update the default role with the correct LOGTO_DEFAULT_ROLE_ID
            echo -e "${BLUE}  → Updating default role with LOGTO_DEFAULT_ROLE_ID...${NC}"
            docker compose exec -T postgres bash -c "PGPASSWORD=password psql -U postgres -d originvault -c \"UPDATE role SET \\\"logToRoleIds\\\" = '{\\\"$LOGTO_DEFAULT_ROLE_ID\\\"}' WHERE name = 'default';\" 2>&1" | grep -v "UPDATE" | grep -v "^$" || true
            print_success "Default role updated with LOGTO_DEFAULT_ROLE_ID"
        else
            # If no LOGTO_DEFAULT_ROLE_ID, try to get it from shared config or Vault
            echo -e "${BLUE}  → LOGTO_DEFAULT_ROLE_ID not set, trying to get from config...${NC}"
            # Try to get from shared config file
            COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-${COMPOSE_DIR##*/}}"
            VOLUME_NAME="${COMPOSE_PROJECT_NAME}_logto_config"
            LOGTO_DEFAULT_ROLE_ID=$(docker run --rm -v "$VOLUME_NAME:/shared" alpine sh -c "grep '^LOGTO_DEFAULT_ROLE_ID=' /shared/.env.logto 2>/dev/null | cut -d= -f2 | tr -d '\"'" 2>/dev/null || echo "")
            
            # If still not found, try Vault (correct path: kv/ove/config/public, field: LOGTO_DEFAULT_ROLE_ID)
            if [ -z "$LOGTO_DEFAULT_ROLE_ID" ] || [ "$LOGTO_DEFAULT_ROLE_ID" = "null" ] || [ "$LOGTO_DEFAULT_ROLE_ID" = "" ]; then
                LOGTO_DEFAULT_ROLE_ID=$(docker compose exec -T vault vault kv get -field=LOGTO_DEFAULT_ROLE_ID kv/ove/config/public 2>/dev/null || echo "")
            fi
            
            if [ -n "$LOGTO_DEFAULT_ROLE_ID" ] && [ "$LOGTO_DEFAULT_ROLE_ID" != "null" ] && [ "$LOGTO_DEFAULT_ROLE_ID" != "" ]; then
                echo -e "${BLUE}  → Found LOGTO_DEFAULT_ROLE_ID: $LOGTO_DEFAULT_ROLE_ID${NC}"
                docker compose exec -T postgres bash -c "PGPASSWORD=password psql -U postgres -d originvault -c \"UPDATE role SET \\\"logToRoleIds\\\" = '{\\\"$LOGTO_DEFAULT_ROLE_ID\\\"}' WHERE name = 'default';\" 2>&1" | grep -v "UPDATE" | grep -v "^$" || true
                print_success "Default role updated with LOGTO_DEFAULT_ROLE_ID from config"
            else
                echo -e "${YELLOW}  → LOGTO_DEFAULT_ROLE_ID not found in config or Vault${NC}"
                echo -e "${YELLOW}  → Default role exists but may not have Logto role ID linked${NC}"
            fi
        fi
    fi
    
    # Mark MigrateData migration as run to skip it
    MIGRATE_DATA_TIMESTAMP="1695740345977"
    echo -e "${BLUE}  → Marking MigrateData migration as run...${NC}"
    docker compose exec -T postgres bash -c "PGPASSWORD=password psql -U postgres -d originvault -c \"INSERT INTO migrations (timestamp, name) VALUES ($MIGRATE_DATA_TIMESTAMP, 'MigrateData1695740345977') ON CONFLICT DO NOTHING;\" 2>&1" | grep -v "INSERT" | grep -v "^$" || true
    
    # Also ensure key table has the required columns (they may have been rolled back)
    echo -e "${BLUE}  → Ensuring key table has required columns...${NC}"
    docker compose exec -T postgres bash -c "PGPASSWORD=password psql -U postgres -d originvault << 'EOF'
ALTER TABLE \"key\" ADD COLUMN IF NOT EXISTS \"customerId\" uuid;
ALTER TABLE \"key\" ADD COLUMN IF NOT EXISTS \"createdAt\" timestamptz;
ALTER TABLE \"key\" ADD COLUMN IF NOT EXISTS \"updatedAt\" timestamptz;
ALTER TABLE \"key\" ADD COLUMN IF NOT EXISTS \"publicKeyAlias\" text;

-- Add foreign key constraint if it doesn't exist
DO \$\$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name = 'FK_6025cb4f8a7b714e138d8531f47'
  ) THEN
    ALTER TABLE \"key\" ADD CONSTRAINT \"FK_6025cb4f8a7b714e138d8531f47\" 
    FOREIGN KEY (\"customerId\") REFERENCES customer(\"customerId\") ON DELETE CASCADE;
  END IF;
END \$\$;
EOF
" 2>&1 | grep -v "ALTER TABLE" | grep -v "DO" | grep -v "^$" || true
    
    # Only retry if tables don't exist (meaning migrations rolled back)
    # If tables exist, migrations succeeded except for MigrateData, so we just marked it as run
    if [ "$TABLES_EXIST" != "3" ]; then
        echo -e "${BLUE}  → Tables missing, retrying remaining migrations...${NC}"
        docker compose exec -T studio sh -c "cd /home/node/app && npm run migrate" 2>&1 | grep -E "(Migration|error|executed successfully)" | sed 's/^/    /' || true
        
        # After migrations, apply LOGTO_DEFAULT_ROLE_ID if we have it and table now exists
        if [ -n "$LOGTO_DEFAULT_ROLE_ID" ] && [ "$LOGTO_DEFAULT_ROLE_ID" != "null" ] && [ "$LOGTO_DEFAULT_ROLE_ID" != "" ]; then
            echo -e "${BLUE}  → Applying LOGTO_DEFAULT_ROLE_ID after migrations...${NC}"
            ROLE_TABLE_EXISTS_NOW=$(docker compose exec -T postgres bash -c "PGPASSWORD=password psql -U postgres -d originvault -tAc \"SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'role';\" 2>/dev/null" | tr -d ' ' || echo "0")
            if [ "$ROLE_TABLE_EXISTS_NOW" = "1" ]; then
                ROLE_EXISTS_NOW=$(docker compose exec -T postgres bash -c "PGPASSWORD=password psql -U postgres -d originvault -tAc \"SELECT COUNT(*) FROM role WHERE name = 'default';\" 2>/dev/null" | tr -d ' ' || echo "0")
                if [ "$ROLE_EXISTS_NOW" = "1" ]; then
                    docker compose exec -T postgres bash -c "PGPASSWORD=password psql -U postgres -d originvault -c \"UPDATE role SET \\\"logToRoleIds\\\" = '{\\\"$LOGTO_DEFAULT_ROLE_ID\\\"}' WHERE name = 'default';\" 2>&1" | grep -v "UPDATE" | grep -v "^$" || true
                    print_success "Default role updated with LOGTO_DEFAULT_ROLE_ID after migrations"
                else
                    # Create it if it doesn't exist
                    docker compose exec -T postgres bash -c "PGPASSWORD=password psql -U postgres -d originvault -c \"INSERT INTO role (\\\"roleTypeId\\\", name, \\\"logToRoleIds\\\") VALUES (gen_random_uuid(), 'default', '{\\\"$LOGTO_DEFAULT_ROLE_ID\\\"}'::text[]) ON CONFLICT DO NOTHING;\" 2>&1" | grep -v "INSERT" | grep -v "^$" || true
                    print_success "Default role created with LOGTO_DEFAULT_ROLE_ID after migrations"
                fi
            fi
        fi
    else
        echo -e "${BLUE}  → Tables already exist, MigrateData marked as run${NC}"
    fi
    print_success "Studio migrations completed"
elif echo "$MIGRATION_OUTPUT" | grep -q "Migration.*has been executed successfully\|No migrations pending"; then
    print_success "Studio migrations completed successfully"
else
    # Check if there are any actual errors
    if echo "$MIGRATION_OUTPUT" | grep -qi "error\|failed"; then
        print_warning "Studio migrations may have issues - check logs"
        echo -e "${BLUE}  → Check Studio logs: docker compose logs studio${NC}"
        echo -e "${BLUE}  → Migration output:${NC}"
        echo "$MIGRATION_OUTPUT" | tail -20 | sed 's/^/    /'
    else
        print_success "Studio migrations appear to have completed"
    fi
fi
echo ""

# Step 13: Wait for and initialize Vault
print_step "Waiting for HashiCorp Vault to be ready..."
echo -e "${BLUE}  → Checking Vault health...${NC}"
sleep 3
waited=0
while ! docker compose -f "$COMPOSE_DIR/docker-compose.yml" exec -T vault vault status > /dev/null 2>&1; do
    echo -e "${BLUE}    Waiting for Vault... (${waited}s)${NC}"
    sleep 2
    waited=$((waited + 2))
    if [ $waited -gt 30 ]; then
        print_warning "Vault did not become ready in time (continuing anyway)"
        break
    fi
done

if docker compose -f "$COMPOSE_DIR/docker-compose.yml" exec -T vault vault status > /dev/null 2>&1; then
    print_success "Vault is ready"
    
    # Check if Vault is already initialized (idempotent)
    echo -e "${BLUE}  → Checking if Vault is already initialized...${NC}"
    TRANSIT_ENABLED=$(docker compose -f "$COMPOSE_DIR/docker-compose.yml" exec -T vault vault secrets list 2>/dev/null | grep -q "transit" && echo "yes" || echo "no")
    
    if [ "$TRANSIT_ENABLED" = "no" ]; then
        echo -e "${BLUE}  → Initializing Vault (enabling engines and creating keys)...${NC}"
        # Run vault-init service to set up engines and keys
        docker compose -f "$COMPOSE_DIR/docker-compose.yml" up -d vault-init 2>&1 | grep -E "(Creating|Created|Starting|Started)" | sed 's/^/    /' || true
        
        # Wait for vault-init to complete
        sleep 5
        print_success "Vault initialized with Transit and KV engines"
    else
        print_success "Vault already initialized"
    fi
    
    # Verify keys exist
    echo -e "${BLUE}  → Verifying keys...${NC}"
    SIGNING_KEY_EXISTS=$(docker compose -f "$COMPOSE_DIR/docker-compose.yml" exec -T vault vault read transit/keys/ove-content-signing > /dev/null 2>&1 && echo "yes" || echo "no")
    if [ "$SIGNING_KEY_EXISTS" = "yes" ]; then
        print_success "Signing key (ove-content-signing) exists"
    else
        print_warning "Signing key not found (may need manual creation)"
    fi
else
    print_warning "Vault is not available (skipping initialization)"
    echo -e "${YELLOW}    Vault will be initialized automatically when it becomes ready${NC}"
fi
echo ""

# Restart Studio after Vault initialization to load role IDs from Vault
print_step "Restarting Studio to load role IDs from Vault..."
cd "$COMPOSE_DIR"
docker compose restart studio > /dev/null 2>&1 || true
sleep 5  # Give Studio time to restart
echo -e "${BLUE}  → Waiting for Studio to be ready after restart...${NC}"
waited=0
max_wait=30
while [ $waited -lt $max_wait ]; do
    if docker compose exec -T studio sh -c "curl -s http://localhost:3000/health > /dev/null 2>&1" 2>/dev/null; then
        break
    fi
    sleep 2
    waited=$((waited + 2))
done
if [ $waited -lt $max_wait ]; then
    print_success "Studio restarted and ready"
else
    print_warning "Studio may not be fully ready, continuing anyway"
fi
echo ""

# Step 14: Initialize engine database tables
print_step "Initializing engine database tables..."
INIT_SQL="$ENGINE_ROOT/packages/ove-storage/src/migrations/init.sql"

if [ -f "$INIT_SQL" ]; then
    echo -e "${BLUE}  → Creating trust_records table...${NC}"
    echo -e "${BLUE}  → Creating system_config table...${NC}"
    echo -e "${BLUE}  → Setting up indexes and triggers...${NC}"
    (
        cd "$COMPOSE_DIR"
        cat "$INIT_SQL" | docker compose exec -T postgres bash -c "PGPASSWORD=password psql -U postgres -d originvault" 2>&1 | \
          grep -E "(CREATE|ALTER)" | grep -v "already exists" | grep -v "does not exist, skipping" | sed 's/^/    /' || true
    )
    print_success "Engine database tables initialized"
else
    print_warning "init.sql not found at: $INIT_SQL"
    print_warning "Skipping engine table creation"
fi
echo ""

# Save to .env.local (always update)
# Extract App ID from Docker volume (the actual source of truth)
ENV_FILE="$ENGINE_ROOT/apps/put-web/.env.local"
print_step "Extracting App ID from Logto configuration..."

# Wait a moment for the volume to be fully written
sleep 2

# Read from the Docker volume directly
# Get the compose project name (directory name or COMPOSE_PROJECT_NAME env var)
COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-${COMPOSE_DIR##*/}}"
VOLUME_NAME="${COMPOSE_PROJECT_NAME}_logto_config"

APP_ID=$(docker run --rm -v "$VOLUME_NAME:/shared" alpine sh -c "grep '^VITE_LOGTO_APP_ID=' /shared/.env.logto 2>/dev/null | cut -d= -f2 | tr -d '\"'" 2>/dev/null || echo "")

if [ -n "$APP_ID" ] && [ "$APP_ID" != "null" ] && [ "$APP_ID" != "" ]; then
    # Create or update .env.local with the new App ID
    if [ -f "$ENV_FILE" ]; then
        # Update existing file, preserving other vars
        grep -v "^VITE_LOGTO_APP_ID=" "$ENV_FILE" > "${ENV_FILE}.tmp" 2>/dev/null || true
        echo "VITE_LOGTO_APP_ID=$APP_ID" >> "${ENV_FILE}.tmp"
        mv "${ENV_FILE}.tmp" "$ENV_FILE"
    else
        # Create new file
        echo "VITE_LOGTO_APP_ID=$APP_ID" > "$ENV_FILE"
    fi
    print_success "App ID saved to apps/put-web/.env.local: $APP_ID"
    echo -e "${BLUE}  → Frontend will use App ID: $APP_ID${NC}"
    echo ""
    echo -e "${YELLOW}  ⚠️  IMPORTANT: Frontend App ID Reset${NC}"
    echo -e "${YELLOW}  → If frontend is running, restart it to pick up the new App ID${NC}"
    echo -e "${YELLOW}  → Old App IDs have been removed from Logto${NC}"
    echo -e "${YELLOW}  → Verify in frontend .env.local: VITE_LOGTO_APP_ID=$APP_ID${NC}"
else
    print_warning "Could not extract App ID from Logto configuration"
    echo -e "${BLUE}  → Check logto-init logs: docker compose logs logto-init${NC}"
    echo -e "${BLUE}  → Or check volume: docker run --rm -v $VOLUME_NAME:/shared alpine cat /shared/.env.logto${NC}"
    echo -e "${YELLOW}  → You may need to manually check Logto console for the App ID${NC}"
fi
echo ""

# Step: Bootstrap admin user account
print_step "Bootstrapping admin user account in Studio..."

# Restart studio-node to ensure it picks up the webhook secret from Vault/shared config
echo -e "${BLUE}  → Restarting studio-node to load webhook secret...${NC}"
cd "$COMPOSE_DIR"
docker compose restart studio-node > /dev/null 2>&1 || true
sleep 3  # Give studio-node time to restart and load config
echo -e "${BLUE}  → Waiting for studio-node to be ready after restart...${NC}"
if wait_for_service "http://localhost:3004/health" 30; then
    print_success "studio-node restarted and ready"
else
    print_warning "studio-node may not be fully ready, continuing anyway"
fi
echo ""

echo -e "${BLUE}  → Getting admin user ID from Logto...${NC}"

# Get admin username from config
ADMIN_USERNAME_FROM_CONFIG=$(docker run --rm -v "$VOLUME_NAME:/shared" alpine sh -c "grep '^LOGTO_ADMIN_USERNAME=' /shared/.env.logto 2>/dev/null | cut -d= -f2 | tr -d '\"'" 2>/dev/null || echo "${ADMIN_USERNAME}")

# Use bootstrapper app to query Logto API (it has Management API access)
BOOTSTRAPPER_APP_ID="bootstrapper"
BOOTSTRAPPER_APP_SECRET="bootstrapper_secret"

# Get M2M token using bootstrapper
M2M_TOKEN_RESPONSE=$(curl -s -X POST http://localhost:3001/oidc/token \
    -H "Content-Type: application/x-www-form-urlencoded" \
    -d "grant_type=client_credentials&client_id=${BOOTSTRAPPER_APP_ID}&client_secret=${BOOTSTRAPPER_APP_SECRET}&resource=https://default.logto.app/api&scope=all" 2>/dev/null || echo "")

M2M_TOKEN=$(echo "$M2M_TOKEN_RESPONSE" | grep -o '"access_token":"[^"]*"' | cut -d'"' -f4 || echo "")

ADMIN_USER_ID=""
if [ -n "$M2M_TOKEN" ]; then
    # Query Logto API for user by username
    USERS_RESPONSE=$(curl -s -X GET "http://localhost:3001/api/users?search=${ADMIN_USERNAME_FROM_CONFIG}" \
        -H "Authorization: Bearer $M2M_TOKEN" 2>/dev/null || echo "")
    ADMIN_USER_ID=$(echo "$USERS_RESPONSE" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4 || echo "")
fi

if [ -n "$ADMIN_USER_ID" ] && [ "$ADMIN_USER_ID" != "null" ] && [ "$ADMIN_USER_ID" != "" ]; then
    echo -e "${BLUE}  → Found admin user ID: $ADMIN_USER_ID${NC}"
    
    # Verify LOGTO_DEFAULT_ROLE_ID is available (Studio needs this for bootstrap)
    DEFAULT_ROLE_ID_FROM_CONFIG=$(docker run --rm -v "$VOLUME_NAME:/shared" alpine sh -c "grep '^LOGTO_DEFAULT_ROLE_ID=' /shared/.env.logto 2>/dev/null | cut -d= -f2 | tr -d '\"'" 2>/dev/null || echo "")
    if [ -z "$DEFAULT_ROLE_ID_FROM_CONFIG" ] || [ "$DEFAULT_ROLE_ID_FROM_CONFIG" = "null" ] || [ "$DEFAULT_ROLE_ID_FROM_CONFIG" = "" ]; then
        print_warning "LOGTO_DEFAULT_ROLE_ID not found in shared config"
        echo -e "${YELLOW}  → Bootstrap may fail - Studio needs LOGTO_DEFAULT_ROLE_ID to assign Portal role${NC}"
        echo -e "${YELLOW}  → Check that init-logto.sh completed successfully and created the Portal role${NC}"
    else
        echo -e "${BLUE}  → LOGTO_DEFAULT_ROLE_ID found: $DEFAULT_ROLE_ID_FROM_CONFIG${NC}"
    fi
    
    echo -e "${BLUE}  → Waiting for Studio services to be fully ready...${NC}"
    
    # Wait for Studio Node to be ready
    STUDIO_NODE_URL="http://localhost:3004"
    if wait_for_service "$STUDIO_NODE_URL/health" 30; then
        echo -e "${BLUE}  → Bootstrapping admin user account...${NC}"
        
        # Get webhook secret for signature
        WEBHOOK_SECRET=$(docker run --rm -v "$VOLUME_NAME:/shared" alpine sh -c "grep '^LOGTO_WEBHOOK_SECRET=' /shared/.env.logto 2>/dev/null | cut -d= -f2 | tr -d '\"'" 2>/dev/null || echo "")
        
        if [ -z "$WEBHOOK_SECRET" ] || [ "$WEBHOOK_SECRET" = "null" ] || [ "$WEBHOOK_SECRET" = "" ]; then
            print_error "Webhook secret not found in shared config"
            echo -e "${YELLOW}  → Checking Vault for webhook secret...${NC}"
            # Try to get from Vault as fallback (correct path: kv/ove/config, field: LOGTO_WEBHOOK_SECRET)
            WEBHOOK_SECRET=$(docker compose exec -T vault vault kv get -field=LOGTO_WEBHOOK_SECRET kv/ove/config 2>/dev/null || echo "")
            
            if [ -n "$WEBHOOK_SECRET" ] && [ "$WEBHOOK_SECRET" != "null" ] && [ "$WEBHOOK_SECRET" != "" ]; then
                echo -e "${BLUE}  → Found webhook secret in Vault${NC}"
            else
                print_error "Webhook secret not found in Vault or shared config"
                echo -e "${YELLOW}  → Bootstrap will fail - studio-node requires LOGTO_WEBHOOK_SECRET${NC}"
                echo -e "${YELLOW}  → Check that logto-init completed successfully${NC}"
            fi
        fi
        
        # Create Logto PostRegister webhook payload format
        # Logto sends: { user: { id, primaryEmail, name }, event: "PostRegister", ... }
        # The transformer accepts: user, data, or userId
        WEBHOOK_PAYLOAD="{
            \"user\": {
                \"id\": \"$ADMIN_USER_ID\",
                \"primaryEmail\": \"admin@originvault.io\",
                \"name\": \"System Admin\"
            },
            \"event\": \"PostRegister\",
            \"userId\": \"$ADMIN_USER_ID\"
        }"
        
        # Compute webhook signature for the original payload (Logto format)
        # studio-node will re-sign the transformed payload when forwarding to Studio
        SIGNATURE=""
        if [ -n "$WEBHOOK_SECRET" ] && [ "$WEBHOOK_SECRET" != "null" ] && [ "$WEBHOOK_SECRET" != "" ]; then
            # Compute HMAC-SHA256 signature using the webhook secret
            # Use the exact payload string (compact JSON, no extra spaces)
            PAYLOAD_STRING="{\"user\":{\"id\":\"$ADMIN_USER_ID\",\"primaryEmail\":\"admin@originvault.io\",\"name\":\"System Admin\"},\"event\":\"PostRegister\",\"userId\":\"$ADMIN_USER_ID\"}"
            SIGNATURE=$(echo -n "$PAYLOAD_STRING" | openssl dgst -sha256 -hmac "$WEBHOOK_SECRET" 2>/dev/null | cut -d' ' -f2 || echo "")
            if [ -n "$SIGNATURE" ]; then
                echo -e "${BLUE}  → Computed webhook signature${NC}"
            else
                echo -e "${YELLOW}  ⚠️  Failed to compute signature (openssl may not be available)${NC}"
            fi
        else
            echo -e "${YELLOW}  ⚠️  No webhook secret found, bootstrap may fail${NC}"
        fi
        
        # Call webhook endpoint (studio-node will transform and forward to Studio)
        if [ -n "$SIGNATURE" ] && [ "$SIGNATURE" != "" ]; then
            BOOTSTRAP_RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$STUDIO_NODE_URL/webhooks/logto" \
                -H "Content-Type: application/json" \
                -H "logto-signature-sha-256: $SIGNATURE" \
                -d "$WEBHOOK_PAYLOAD" 2>/dev/null || echo "")
        else
            # Try without signature (may work in dev mode)
            BOOTSTRAP_RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$STUDIO_NODE_URL/webhooks/logto" \
                -H "Content-Type: application/json" \
                -d "$WEBHOOK_PAYLOAD" 2>/dev/null || echo "")
        fi
        
        # Extract HTTP status code and body
        BOOTSTRAP_HTTP_CODE=$(echo "$BOOTSTRAP_RESPONSE" | tail -n1 || echo "000")
        BOOTSTRAP_BODY=$(echo "$BOOTSTRAP_RESPONSE" | sed '$d' || echo "")
        
        if [ "$BOOTSTRAP_HTTP_CODE" = "200" ]; then
            if echo "$BOOTSTRAP_BODY" | grep -q '"success":true' || echo "$BOOTSTRAP_BODY" | grep -q '"success": true'; then
                CUSTOMER_ID=$(echo "$BOOTSTRAP_BODY" | grep -o '"customerId":"[^"]*"' | head -1 | cut -d'"' -f4 || echo "")
                print_success "Admin user bootstrapped successfully"
                if [ -n "$CUSTOMER_ID" ]; then
                    echo -e "${BLUE}  → Customer ID: $CUSTOMER_ID${NC}"
                    echo -e "${BLUE}  → Storing system admin customer ID in Vault...${NC}"
                    CUSTOMER_ID_STORAGE_SUCCESS=false
                    CUSTOMER_ID_ERROR=""
                    
                    # Try patch first
                    CUSTOMER_ID_PATCH_OUTPUT=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv patch kv/ove/config \
                        SYSTEM_ADMIN_CUSTOMER_ID="$CUSTOMER_ID" 2>&1)
                    CUSTOMER_ID_PATCH_EXIT=$?
                    
                    if [ $CUSTOMER_ID_PATCH_EXIT -eq 0 ]; then
                        CUSTOMER_ID_STORAGE_SUCCESS=true
                    else
                        # Patch failed, try put
                        CUSTOMER_ID_PUT_OUTPUT=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv put kv/ove/config \
                            SYSTEM_ADMIN_CUSTOMER_ID="$CUSTOMER_ID" 2>&1)
                        CUSTOMER_ID_PUT_EXIT=$?
                        
                        if [ $CUSTOMER_ID_PUT_EXIT -eq 0 ]; then
                            CUSTOMER_ID_STORAGE_SUCCESS=true
                        else
                            CUSTOMER_ID_ERROR="$CUSTOMER_ID_PUT_OUTPUT"
                        fi
                    fi
                    
                    if [ "$CUSTOMER_ID_STORAGE_SUCCESS" = "true" ]; then
                        echo -e "${GREEN}  ✓ System admin customer ID stored in Vault${NC}"
                        # Verify it was stored
                        VERIFY_CUSTOMER_ID=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get -field=SYSTEM_ADMIN_CUSTOMER_ID kv/ove/config 2>/dev/null || echo "")
                        if [ -n "$VERIFY_CUSTOMER_ID" ] && [ "$VERIFY_CUSTOMER_ID" = "$CUSTOMER_ID" ]; then
                            echo -e "${GREEN}  ✓ Verified SYSTEM_ADMIN_CUSTOMER_ID in Vault${NC}"
                        else
                            echo -e "${YELLOW}  ⚠️  SYSTEM_ADMIN_CUSTOMER_ID may not have been stored correctly (verify returned: ${VERIFY_CUSTOMER_ID:-empty})${NC}"
                        fi
                    else
                        echo -e "${YELLOW}  ⚠️  Could not store customer ID in Vault${NC}"
                        if [ -n "$CUSTOMER_ID_ERROR" ]; then
                            echo -e "${BLUE}  → Error: ${CUSTOMER_ID_ERROR}${NC}"
                        fi
                    fi
                fi
            else
                print_warning "Bootstrap response indicates failure"
                echo -e "${BLUE}  → Response: $BOOTSTRAP_BODY${NC}"
            fi
        else
            # Check if customer already exists (idempotent)
            if echo "$BOOTSTRAP_BODY" | grep -q "already exists\|duplicate"; then
                print_success "Customer already exists (bootstrap is idempotent)"
                # Extract customer ID from response or query database
                CUSTOMER_ID=$(echo "$BOOTSTRAP_BODY" | grep -o '"customerId":"[^"]*"' | head -1 | cut -d'"' -f4 || echo "")
                
                # If not in response, query database
                if [ -z "$CUSTOMER_ID" ] || [ "$CUSTOMER_ID" = "null" ] || [ "$CUSTOMER_ID" = "" ]; then
                    echo -e "${BLUE}  → Customer ID not in response, querying database...${NC}"
                    ADMIN_EMAIL_FROM_CONFIG=$(docker run --rm -v "$VOLUME_NAME:/shared" alpine sh -c "grep '^LOGTO_ADMIN_USERNAME=' /shared/.env.logto 2>/dev/null | cut -d= -f2 | tr -d '\"'" 2>/dev/null || echo "${ADMIN_USERNAME}")
                    ADMIN_EMAIL="${ADMIN_EMAIL_FROM_CONFIG}@originvault.io"
                    CUSTOMER_ID=$(docker compose exec -T postgres bash -c "PGPASSWORD=password psql -U postgres -d originvault -t -A -c \"SELECT \\\"customerId\\\" FROM customer WHERE email = '$ADMIN_EMAIL' LIMIT 1;\" 2>/dev/null" | tr -d ' ' || echo "")
                fi
                
                # Store customer ID in Vault if found
                if [ -n "$CUSTOMER_ID" ] && [ "$CUSTOMER_ID" != "null" ] && [ "$CUSTOMER_ID" != "" ]; then
                    echo -e "${BLUE}  → Customer ID: $CUSTOMER_ID${NC}"
                    echo -e "${BLUE}  → Storing system admin customer ID in Vault...${NC}"
                    if docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv patch kv/ove/config \
                        SYSTEM_ADMIN_CUSTOMER_ID="$CUSTOMER_ID" 2>/dev/null || \
                       docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv put kv/ove/config \
                        SYSTEM_ADMIN_CUSTOMER_ID="$CUSTOMER_ID" 2>/dev/null; then
                        echo -e "${GREEN}  ✓ System admin customer ID stored in Vault${NC}"
                    else
                        echo -e "${YELLOW}  ⚠️  Could not store customer ID in Vault (Vault may not be available)${NC}"
                    fi
                else
                    echo -e "${YELLOW}  ⚠️  Could not find customer ID (may need manual intervention)${NC}"
                fi
            else
                print_warning "Bootstrap failed with HTTP $BOOTSTRAP_HTTP_CODE"
                echo -e "${BLUE}  → Response: $BOOTSTRAP_BODY${NC}"
                echo -e "${YELLOW}  → You may need to manually trigger bootstrap later${NC}"
            fi
        fi
    else
        print_warning "Studio services not ready, skipping bootstrap"
        echo -e "${YELLOW}  → Bootstrap will need to be triggered manually later${NC}"
    fi
else
    print_warning "Could not find admin user ID, skipping bootstrap"
    echo -e "${YELLOW}  → Bootstrap will need to be triggered manually later${NC}"
fi
echo ""

# Step: Store Logto configuration in Vault (for server-cloud fallback)
print_step "Storing Logto configuration in Vault..."
cd "$COMPOSE_DIR"
echo -e "${BLUE}  → Storing LOGTO_ENDPOINT...${NC}"
VAULT_STORAGE_SUCCESS=false
VAULT_ERROR=""

# Try patch first
PATCH_OUTPUT=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv patch kv/ove/config LOGTO_ENDPOINT="http://logto:3001" 2>&1)
PATCH_EXIT=$?

if [ $PATCH_EXIT -eq 0 ]; then
    VAULT_STORAGE_SUCCESS=true
else
    # Patch failed, try put
    PUT_OUTPUT=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv put kv/ove/config LOGTO_ENDPOINT="http://logto:3001" 2>&1)
    PUT_EXIT=$?
    
    if [ $PUT_EXIT -eq 0 ]; then
        VAULT_STORAGE_SUCCESS=true
    else
        VAULT_ERROR="$PUT_OUTPUT"
    fi
fi

if [ "$VAULT_STORAGE_SUCCESS" = "true" ]; then
    echo -e "${GREEN}  ✓ LOGTO_ENDPOINT stored in Vault${NC}"
    # Verify it was stored
    VERIFY_VALUE=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get -field=LOGTO_ENDPOINT kv/ove/config 2>/dev/null || echo "")
    if [ -n "$VERIFY_VALUE" ] && [ "$VERIFY_VALUE" = "http://logto:3001" ]; then
        echo -e "${GREEN}  ✓ Verified LOGTO_ENDPOINT in Vault${NC}"
    else
        echo -e "${YELLOW}  ⚠️  LOGTO_ENDPOINT may not have been stored correctly (verify returned: ${VERIFY_VALUE:-empty})${NC}"
    fi
else
    echo -e "${YELLOW}  ⚠️  Could not store LOGTO_ENDPOINT in Vault${NC}"
    if [ -n "$VAULT_ERROR" ]; then
        echo -e "${BLUE}  → Error: ${VAULT_ERROR}${NC}"
    fi
    echo -e "${BLUE}  → Debug: Checking Vault status...${NC}"
    docker compose exec -T vault vault status > /dev/null 2>&1 && echo -e "${BLUE}    Vault is accessible${NC}" || echo -e "${YELLOW}    Vault may not be ready${NC}"
    echo -e "${BLUE}  → Debug: Attempting manual test...${NC}"
    docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get kv/ove/config 2>&1 | head -5 || echo -e "${YELLOW}    Cannot read from Vault${NC}"
fi

echo -e "${BLUE}  → Extracting M2M app credentials from shared config...${NC}"
LOGTO_M2M_APP_ID=$(docker run --rm -v "$VOLUME_NAME:/shared" alpine sh -c "grep '^LOGTO_M2M_APP_ID=' /shared/.env.logto 2>/dev/null | cut -d= -f2 | tr -d '\"'" 2>/dev/null || echo "")
LOGTO_M2M_APP_SECRET=$(docker run --rm -v "$VOLUME_NAME:/shared" alpine sh -c "grep '^LOGTO_M2M_APP_SECRET=' /shared/.env.logto 2>/dev/null | cut -d= -f2 | tr -d '\"'" 2>/dev/null || echo "")

if [ -n "$LOGTO_M2M_APP_ID" ] && [ "$LOGTO_M2M_APP_ID" != "null" ] && [ "$LOGTO_M2M_APP_ID" != "" ] && \
   [ -n "$LOGTO_M2M_APP_SECRET" ] && [ "$LOGTO_M2M_APP_SECRET" != "null" ] && [ "$LOGTO_M2M_APP_SECRET" != "" ]; then
    echo -e "${BLUE}  → Storing LOGTO_M2M_APP_ID and LOGTO_M2M_APP_SECRET...${NC}"
    M2M_STORAGE_SUCCESS=false
    M2M_ERROR=""
    
    # Try patch first
    M2M_PATCH_OUTPUT=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv patch kv/ove/config \
        LOGTO_M2M_APP_ID="$LOGTO_M2M_APP_ID" \
        LOGTO_M2M_APP_SECRET="$LOGTO_M2M_APP_SECRET" 2>&1)
    M2M_PATCH_EXIT=$?
    
    if [ $M2M_PATCH_EXIT -eq 0 ]; then
        M2M_STORAGE_SUCCESS=true
    else
        # Patch failed, try put
        M2M_PUT_OUTPUT=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv put kv/ove/config \
            LOGTO_M2M_APP_ID="$LOGTO_M2M_APP_ID" \
            LOGTO_M2M_APP_SECRET="$LOGTO_M2M_APP_SECRET" 2>&1)
        M2M_PUT_EXIT=$?
        
        if [ $M2M_PUT_EXIT -eq 0 ]; then
            M2M_STORAGE_SUCCESS=true
        else
            M2M_ERROR="$M2M_PUT_OUTPUT"
        fi
    fi
    
    if [ "$M2M_STORAGE_SUCCESS" = "true" ]; then
        echo -e "${GREEN}  ✓ M2M app credentials stored in Vault${NC}"
        # Verify storage
        VERIFY_APP_ID=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get -field=LOGTO_M2M_APP_ID kv/ove/config 2>/dev/null || echo "")
        if [ -n "$VERIFY_APP_ID" ] && [ "$VERIFY_APP_ID" = "$LOGTO_M2M_APP_ID" ]; then
            echo -e "${GREEN}  ✓ Verified LOGTO_M2M_APP_ID in Vault${NC}"
        else
            echo -e "${YELLOW}  ⚠️  LOGTO_M2M_APP_ID may not have been stored correctly${NC}"
        fi
        
        # Fetch M2M token and store it (for immediate use by server-cloud)
        echo -e "${BLUE}  → Fetching M2M access token from Logto...${NC}"
        # Create base64 encoded credentials (handle both GNU and BSD base64)
        M2M_AUTH=$(echo -n "$LOGTO_M2M_APP_ID:$LOGTO_M2M_APP_SECRET" | base64 -w 0 2>/dev/null || echo -n "$LOGTO_M2M_APP_ID:$LOGTO_M2M_APP_SECRET" | base64 | tr -d '\n')
        # Try from host first (if port is exposed), then from container with env var
        M2M_TOKEN_RESPONSE=$(curl -s -X POST "http://localhost:3001/oidc/token" \
            -H "Content-Type: application/x-www-form-urlencoded" \
            -H "Authorization: Basic $M2M_AUTH" \
            -d "grant_type=client_credentials&resource=https://default.logto.app/api&scope=all" 2>/dev/null || \
        docker compose exec -T -e M2M_AUTH="$M2M_AUTH" logto sh -c 'curl -s -X POST "http://logto:3001/oidc/token" \
            -H "Content-Type: application/x-www-form-urlencoded" \
            -H "Authorization: Basic $M2M_AUTH" \
            -d "grant_type=client_credentials&resource=https://default.logto.app/api&scope=all"' 2>/dev/null || echo "")
        
        LOGTO_M2M_TOKEN=$(echo "$M2M_TOKEN_RESPONSE" | grep -o '"access_token":"[^"]*"' | cut -d'"' -f4 || echo "")
        
        if [ -n "$LOGTO_M2M_TOKEN" ] && [ "$LOGTO_M2M_TOKEN" != "null" ] && [ "$LOGTO_M2M_TOKEN" != "" ]; then
            echo -e "${BLUE}  → Storing LOGTO_M2M_TOKEN...${NC}"
            if docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv patch kv/ove/config \
                LOGTO_M2M_TOKEN="$LOGTO_M2M_TOKEN" 2>/dev/null || \
               docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv put kv/ove/config \
                LOGTO_M2M_TOKEN="$LOGTO_M2M_TOKEN" 2>/dev/null; then
                echo -e "${GREEN}  ✓ LOGTO_M2M_TOKEN stored in Vault${NC}"
                echo -e "${YELLOW}  ⚠️  Note: M2M tokens expire. If authentication fails, server-cloud can fetch a new token using LOGTO_M2M_APP_ID and LOGTO_M2M_APP_SECRET${NC}"
            else
                echo -e "${YELLOW}  ⚠️  Could not store LOGTO_M2M_TOKEN in Vault${NC}"
            fi
        else
            echo -e "${YELLOW}  ⚠️  Could not fetch M2M token from Logto${NC}"
            echo -e "${YELLOW}  → M2M app credentials are stored, but token fetch failed${NC}"
            echo -e "${YELLOW}  → server-cloud may need to fetch token using LOGTO_M2M_APP_ID and LOGTO_M2M_APP_SECRET${NC}"
        fi
    else
        echo -e "${YELLOW}  ⚠️  Could not store M2M app credentials in Vault${NC}"
        if [ -n "$M2M_ERROR" ]; then
            echo -e "${BLUE}  → Error: ${M2M_ERROR}${NC}"
        fi
    fi
else
    echo -e "${YELLOW}  ⚠️  LOGTO_M2M_APP_ID or LOGTO_M2M_APP_SECRET not found in shared config${NC}"
    echo -e "${YELLOW}  → server-cloud may not be able to fetch customer ID from Logto as fallback${NC}"
fi
echo ""

# Step: Ensure System Admin API Key exists (AFTER bootstrap completes)
# The API key creation requires the customer ID which is only available after bootstrap
print_step "Ensuring system admin API key exists..."
echo -e "${BLUE}  → Checking for API key in Vault...${NC}"
cd "$COMPOSE_DIR"
echo -e "${BLUE}  → Running API key creation script...${NC}"
if ./scripts/ensure-system-admin-api-key.sh; then
    EXIT_CODE=$?
    if [ $EXIT_CODE -eq 0 ]; then
        print_success "System admin API key ready"
    elif [ $EXIT_CODE -eq 2 ]; then
        print_success "System admin API key already exists (skipped)"
    else
        print_warning "API key creation failed (non-fatal, exit code: $EXIT_CODE)"
        echo -e "${YELLOW}  → Run manually: cd tools/dev-cluster && ./scripts/fix-api-key.sh${NC}"
    fi
else
    EXIT_CODE=$?
    print_warning "API key creation failed (non-fatal, exit code: $EXIT_CODE)"
    echo -e "${YELLOW}  → Run manually: cd tools/dev-cluster && ./scripts/fix-api-key.sh${NC}"
    echo -e "${BLUE}  → Check the output above for detailed error messages${NC}"
fi
echo ""

# Step: Import test issuer DID into Veramo (if configured)
# This is done here after Studio is ready, but also done earlier in init-logto.sh
# Running it again here ensures it happens even if init-logto.sh didn't complete
print_step "Importing test issuer DID into Veramo (if configured)..."
echo -e "${BLUE}  → Checking for test issuer DID in Vault...${NC}"
cd "$COMPOSE_DIR/scripts"
if [ -f "lib/logto-bootstrap-lib.sh" ]; then
    # Source the library to get the import function
    . lib/logto-bootstrap-lib.sh 2>/dev/null || true
    if type import_test_issuer_did_to_veramo > /dev/null 2>&1; then
        import_test_issuer_did_to_veramo "originvault"
    else
        echo -e "${YELLOW}  ⚠️  import_test_issuer_did_to_veramo function not available${NC}"
    fi
else
    echo -e "${YELLOW}  ⚠️  logto-bootstrap-lib.sh not found${NC}"
fi
echo ""

# Final summary
echo -e "${GREEN}╔════════════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║                    Provisioning Complete!                     ║${NC}"
echo -e "${GREEN}╚════════════════════════════════════════════════════════════════╝${NC}"
echo ""
echo -e "${BLUE}Authentication:${NC}"
echo -e "  Studio Authentication is ENABLED."
echo -e "  ⚠️  You must login via the Frontend or CLI to anchor proofs on Cheqd."
echo -e "  Webhook listening at: http://studio:3000/account/bootstrap"
echo ""
echo -e "${BLUE}Logto Admin Console:${NC}"
echo -e "  URL:      $LOGTO_BASE_URL"
echo -e "  Username: $ADMIN_USERNAME"
echo -e "  Password: $ADMIN_PASSWORD"
echo ""
echo -e "${BLUE}Integrations:${NC}"
echo -e "  Stripe:   ${STRIPE_SECRET_KEY:+Configured}${STRIPE_SECRET_KEY:-Not Configured}"
echo -e "  SendGrid: ${SENDGRID_API_KEY:+Configured}${SENDGRID_API_KEY:-Not Configured}"
echo ""
echo -e "${BLUE}Database:${NC}"
echo -e "  Host:     localhost:5432"
echo -e "  Database: originvault"
echo -e "  User:     postgres"
echo -e "  Password: password"
echo ""
echo -e "${BLUE}HashiCorp Vault:${NC}"
echo -e "  Address:  http://localhost:8200"
echo -e "  Token:    dev-root-token (development only!)"
echo -e "  Keys:     transit/keys/ove-content-signing"
echo -e "            kv/data/ove/keys/ove-metadata-encryption"
echo ""
echo -e "${BLUE}APP_SECRET (for integrations):${NC}"
echo -e "  $APP_SECRET"
echo ""
echo -e "${YELLOW}Next Steps:${NC}"
echo -e "  1. Start the backend: cd apps/server-cloud && npm run dev"
echo -e "  2. Start the frontend: cd apps/put-web && npm run dev"
echo -e "  3. Visit http://localhost:5173 and start uploading!"
echo ""
echo -e "${BLUE}Or use the CLI:${NC}"
echo -e "  ove start    # Start Docker services"
echo -e "  ove status   # Check status & view credentials"
echo ""
echo -e "${BLUE}SPA Application (already configured):${NC}"
echo -e "  App ID: ov-put-web-app"
echo -e "  Tenant: default"
echo -e "  Redirect URI: http://localhost:5173/auth/callback"
echo -e "  Logout URI: http://localhost:5173"
echo ""
echo -e "${BLUE}Admin Credentials:${NC}"
echo -e "  Username: $ADMIN_USERNAME"
echo -e "  Password: $ADMIN_PASSWORD"
echo -e "  (Retrieve anytime with: ove config --show-password)"
echo -e ""
echo -e "${BLUE}Authentication Options:${NC}"
echo -e "  ✓ Username/Password - Ready to use"
echo -e "  • Social Connectors - Optional: ./scripts/setup-connectors.sh"
echo -e "    (Google, GitHub, Discord, etc.)"
echo ""
print_success "Ready for development! 🚀"
echo ""
echo -e "${YELLOW}💡 TIP: If this script was interrupted, it's safe to re-run!${NC}"
echo -e "${YELLOW}    All operations are idempotent.${NC}"
echo ""

# Optional: Start backend and frontend servers
if [ "$START_SERVERS" = "true" ]; then
    echo ""
    print_step "Starting application servers..."
    echo ""
    
    echo -e "${CYAN}Starting backend in background...${NC}"
    cd "$ENGINE_ROOT/apps/server-cloud"
    npm run dev > "$ENGINE_ROOT/backend.log" 2>&1 &
    BACKEND_PID=$!
    echo "Backend PID: $BACKEND_PID" > "$ENGINE_ROOT/.server-pids"
    print_success "Backend started (PID: $BACKEND_PID)"
    
    echo ""
    echo -e "${CYAN}Starting frontend in background...${NC}"
    cd "$ENGINE_ROOT/apps/put-web"
    npm run dev > "$ENGINE_ROOT/frontend.log" 2>&1 &
    FRONTEND_PID=$!
    echo "Frontend PID: $FRONTEND_PID" >> "$ENGINE_ROOT/.server-pids"
    print_success "Frontend started (PID: $FRONTEND_PID)"
    
    echo ""
    print_success "Application servers started!"
    echo ""
    echo -e "${BLUE}Access the application:${NC}"
    echo -e "  Frontend: http://localhost:5173"
    echo -e "  Backend API: http://localhost:3000"
    echo -e "  API Docs: http://localhost:3000/docs"
    echo ""
    echo -e "${YELLOW}To stop servers:${NC}"
    echo -e "  kill $BACKEND_PID $FRONTEND_PID"
    echo -e "  or: kill \$(cat $ENGINE_ROOT/.server-pids)"
    echo ""
else
    echo -e "${YELLOW}💡 To auto-start servers next time, run with:${NC}"
    echo -e "${YELLOW}   START_SERVERS=true ./scripts/reset-and-provision.sh${NC}"
    echo ""
fi
