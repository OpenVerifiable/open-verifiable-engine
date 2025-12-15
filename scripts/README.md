# Scripts Directory

This directory contains utility scripts for managing the Open Verifiable Engine.

## reset-and-provision.sh

Automated script to reset the database and provision Logto with an admin account.

### What It Does

1. Stops all Docker services and removes volumes
2. Starts services with fresh databases
3. Waits for PostgreSQL and Logto to initialize
4. Retrieves the Logto APP_SECRET from the database
5. Creates an admin user via Logto Admin API
6. Adds user to the default organization
7. Assigns admin role and all user roles
8. Updates sign-in mode to SignIn
9. Initializes engine database tables (trust_records, system_config)

### Usage

```bash
# Basic usage (uses defaults)
./scripts/reset-and-provision.sh

# Custom admin credentials
LOGTO_ADMIN_USERNAME=myusername LOGTO_ADMIN_PASSWORD=mypassword ./scripts/reset-and-provision.sh

# Custom Logto URL
LOGTO_BASE_URL=http://localhost:3002 ./scripts/reset-and-provision.sh
```

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `LOGTO_BASE_URL` | `http://localhost:3002` | Logto Admin API base URL |
| `LOGTO_ADMIN_USERNAME` | `admin` | Admin username to create |
| `LOGTO_ADMIN_PASSWORD` | `admin123` | Admin password to set |

### Requirements

- Docker and Docker Compose installed
- `jq` command-line JSON processor installed
- `curl` for API calls
- Services must be able to start on standard ports

### Output

The script provides colored output showing progress:
- 🔵 Blue arrows (==>) for steps in progress
- ✓ Green checkmarks for successful operations
- ✗ Red X marks for errors
- ⚠ Yellow warnings for non-critical issues

At the end, it displays:
- Logto admin console URL and credentials
- Database connection details
- APP_SECRET for API integrations
- Next steps for development

### Troubleshooting

**Script fails to get APP_SECRET:**
- Check that Logto initialized properly: `docker compose logs logto`
- Verify the database is accessible: `docker compose ps postgres`

**User creation fails:**
- Check Logto is running: `curl http://localhost:3002/oidc/.well-known/openid-configuration`
- Verify the APP_SECRET was retrieved correctly

**Port conflicts:**
- Ensure ports 5432, 3001, 3002, 8333, 8888, 9333 are available
- Check for existing containers: `docker ps`

### Examples

**Fresh development environment:**
```bash
cd /path/to/open-verifiable-engine
./scripts/reset-and-provision.sh
```

**Custom credentials for testing:**
```bash
LOGTO_ADMIN_USERNAME=testuser \
LOGTO_ADMIN_PASSWORD=testpass123 \
./scripts/reset-and-provision.sh
```

**CI/CD environment:**
```bash
#!/bin/bash
export LOGTO_ADMIN_USERNAME=ci_admin
export LOGTO_ADMIN_PASSWORD=$(openssl rand -base64 32)
./scripts/reset-and-provision.sh
```

### What Gets Reset

⚠️ **WARNING**: This script performs destructive operations!

- All Docker volumes are removed (postgres_data, caddy_data, etc.)
- All database tables are dropped and recreated
- All Logto users, applications, and configurations are reset
- All trust records and system configuration are cleared

### What Survives

✓ The following are preserved:
- Source code
- Configuration files (docker-compose.yml, etc.)
- Build artifacts in node_modules and dist directories

## setup-connectors.sh

Interactive helper for setting up social connectors (Google, GitHub, Discord, etc.).

### What It Does

- Displays menu of available social connectors
- Shows step-by-step setup instructions for each provider
- Opens provider developer portals in your browser
- Opens Logto Admin Console for configuration
- Lists currently configured connectors

### Usage

```bash
./scripts/setup-connectors.sh
```

Then select from the menu:
1. Google
2. GitHub
3. Facebook
4. Discord
5. Microsoft (Azure AD)
6. Apple
7. Twitter
8. LinkedIn
9. View current connectors

### Why Not Fully Automated?

Social connectors require OAuth credentials from external providers:
- Google requires a Google Cloud project
- GitHub requires a GitHub OAuth app
- Each provider has different setup processes
- OAuth secrets can't be auto-generated

The helper script **guides** you through the process but can't create the OAuth apps for you.

### Process for Each Connector

1. Script shows setup instructions
2. Script opens provider's developer portal
3. You create OAuth app and get credentials
4. Script opens Logto Admin Console
5. You paste credentials into Logto
6. Connector is ready!

### Example: Setting up GitHub

```bash
./scripts/setup-connectors.sh
# Select option 2 (GitHub)
# Follow instructions to create GitHub OAuth app
# Get Client ID and Secret from GitHub
# Paste into Logto Admin Console
# Done!
```

### Available Connectors

All standard social connectors are supported:
- **Google** - Sign in with Google
- **GitHub** - Sign in with GitHub
- **Facebook** - Sign in with Facebook
- **Discord** - Sign in with Discord
- **Microsoft** - Sign in with Microsoft/Azure AD
- **Apple** - Sign in with Apple ID
- **Twitter** - Sign in with Twitter
- **LinkedIn** - Sign in with LinkedIn

### After Setup

Once configured, users will see social sign-in buttons on the Logto sign-in page.

## Other Scripts

### configure-logto.sh

Legacy script for configuring Logto. Use `reset-and-provision.sh` instead for a complete setup.

### setup-logto.sh

Legacy setup script. Use `reset-and-provision.sh` instead.

### e2e-test.sh

End-to-end testing script for the engine (separate from provisioning).

## diagnose-ngrok.ts

Diagnostic tool for troubleshooting ngrok tunnel issues.

### What It Does

Checks for common ngrok tunnel problems:
- Service availability on expected ports (3000, 3001, 3004, 3900, 5173)
- Conflicting ngrok processes
- ngrok authtoken configuration
- Environment variable configuration
- Tunnel connectivity and health

### Usage

```bash
# Run the diagnostic script
npm run diagnose:ngrok

# Or directly with tsx
npx tsx scripts/diagnose-ngrok.ts
```

### What It Checks

1. **Service Ports**: Verifies services are running on expected ports
   - Backend API (3000)
   - Logto OIDC (3001)
   - Studio Node (3004)
   - S3/Garage (3900)
   - Frontend (5173)

2. **ngrok Processes**: Detects conflicting ngrok processes that might interfere

3. **ngrok Authtoken**: Checks for authtoken in:
   - Environment variables
   - ngrok config files (~/.config/ngrok/ngrok.yml, etc.)

4. **Environment Variables**: Validates required and optional ngrok-related env vars

5. **Tunnel Connectivity**: Tests actual tunnel URLs if available:
   - Backend tunnel health endpoint
   - Studio tunnel connectivity

### Output

The script provides color-coded output:
- ✅ Green: Checks that passed
- ⚠️ Yellow: Warnings (non-critical issues)
- ❌ Red: Failures (critical issues)

### Example Output

```
🔍 Ngrok Tunnel Diagnostic Tool
============================================================

📡 Checking service availability...
✅ Backend API (port 3000)
   Service is running (PID: 12345, Process: node)
✅ Logto OIDC (port 3001)
   Service is running (PID: 12346, Process: node)
...

📊 Diagnostic Results Summary
============================================================
✅ Backend API (port 3000)
   Service is running (PID: 12345, Process: node)

✅ ngrok authtoken
   Authtoken found in environment (length: 51)

✅ Backend tunnel
   Tunnel is accessible and responding (200)

Summary: 8 passed, 1 warnings, 0 failed
```

### Troubleshooting

**Services not running:**
- Start the missing services
- Check docker compose status: `docker compose ps`

**No ngrok authtoken:**
- Get token from: https://dashboard.ngrok.com/get-started/your-authtoken
- Set environment variable: `export NGROK_AUTHTOKEN=your_token`
- Or configure in: `~/.config/ngrok/ngrok.yml`

**Conflicting ngrok processes:**
- Stop other ngrok processes: `pkill ngrok`
- Or use different ports/domains

**Tunnel connectivity failures:**
- Check if services are actually running on the ports
- Verify static domains exist in your ngrok account
- Check if domains are already in use by another tunnel

