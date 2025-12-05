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
print_success "Services stopped and volumes removed"
echo ""

# Step 2: Start services
print_step "Starting services with fresh databases..."
echo -e "${BLUE}  → Creating network and volumes...${NC}"
docker compose up -d postgres master volume filer s3 logto studio vault 2>&1 | grep -E "(Creating|Created|Starting|Started)" | sed 's/^/    /' || true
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
docker compose up -d logto-init

# Wait for logto-init to finish with better logging
echo -e "${BLUE}  → Waiting for logto-init to complete...${NC}"
max_wait=120
waited=0

while [ $waited -lt $max_wait ]; do
    # Check if the container is still running using docker compose ps
    running_containers=$(docker compose ps -q logto-init 2>/dev/null || echo "")
    
    if [ -z "$running_containers" ]; then
        # Container is not running (either finished or hasn't started)
        # Check if it finished successfully
        exit_code=$(docker compose ps -a logto-init --format '{{.ExitCode}}' 2>/dev/null | head -n1 || echo "")
        
        if [ -n "$exit_code" ]; then
            # Container has finished
            if [ "$exit_code" = "0" ]; then
                print_success "Logto configuration completed successfully"
                break
            else
                print_error "Logto configuration failed with exit code: $exit_code"
                echo -e "${BLUE}  → Full logto-init logs:${NC}"
                docker compose logs logto-init
                exit 1
            fi
        else
            # Container hasn't started yet
            echo -e "${BLUE}    Container starting... (${waited}s / ${max_wait}s)${NC}"
        fi
    else
        # Container is still running
        echo -e "${BLUE}    Still running... (${waited}s / ${max_wait}s)${NC}"
    fi
    
    sleep 2
    waited=$((waited + 2))
done

if [ $waited -ge $max_wait ]; then
    print_error "logto-init did not complete in time"
    echo -e "${BLUE}  → Current status:${NC}"
    docker compose ps logto-init
    echo -e "${BLUE}  → Recent logs:${NC}"
    docker compose logs logto-init | tail -n 30
    print_warning "Check logs above to see what happened"
fi
echo ""

# Step 6: Restart Studio to load new config
print_step "Restarting Studio to load configuration..."
docker compose restart studio
print_success "Studio restarted"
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
