# 🚀 `ove-cli` - Open Verifiable Engine CLI

A command-line interface for managing the Open Verifiable Engine.

## Installation

From the engine root:

```bash
cd packages/ove-cli
npm install
npm link
```

## Usage

```bash
ove --help
```

## Commands

### Initialize Engine

```bash
# Interactive setup with custom credentials
ove init

# Use defaults without prompts
ove init --skip-prompts
```

**What it does:**
- Prompts for admin username/password
- Resets database
- Provisions Logto
- Creates admin user
- Initializes HashiCorp Vault (Transit & KV engines, signing keys)
- Configures SPA application
- Saves configuration

### Start Services

```bash
# Start all Docker services
ove start

# Start only infrastructure
ove start --infra

# Start infrastructure and show app start commands
ove start --all
```

### Stop Services

```bash
ove stop
```

### Check Status

```bash
ove status
```

Shows:
- Initialization status
- Admin credentials (password hidden)
- Docker service status
- Last reset time

### View Configuration

```bash
# Show config (password hidden)
ove config

# Show config with password
ove config --show-password
```

### View Logs

```bash
# View all logs
ove logs

# Follow logs (live)
ove logs -f

# View specific service
ove logs logto
ove logs postgres
```

### Reset Engine

```bash
ove reset
```

Prompts for confirmation before resetting.

### Social Connectors

```bash
ove connector
```

Shows link to interactive connector setup script.

**Adobe Creative Cloud Assets Webhook:**
When configuring the Adobe connector during `ove init`, you'll be prompted to set up the Creative Cloud Assets webhook. This will:
- Save OAuth credentials to your `.env` file
- Provide instructions for registering the webhook in Adobe Developer Console
- Configure the webhook endpoint at `/api/adobe/cc-assets/webhook`

## Configuration File

The CLI stores configuration in `.ove-config.json` at the engine root:

```json
{
  "adminUsername": "admin",
  "adminPassword": "your-password",
  "initialized": true,
  "lastReset": "2025-11-23T18:00:00.000Z",
  "spaAppId": "ov-put-web-app"
}
```

## Quick Start

```bash
# 1. Initialize the engine
ove init
# Enter admin credentials when prompted

# 2. Start services
ove start

# 3. View status
ove status

# 4. Start applications (in separate terminals)
cd apps/server-cloud && npm run dev
cd apps/put-web && npm run dev

# 5. Visit http://localhost:5173
```

## Development

```bash
# Run in development mode
npm run dev -- init

# Build for production
npm run build

# Clean build artifacts
npm run clean
```

## Features

- ✅ Interactive credential setup
- ✅ Configuration persistence
- ✅ Service management
- ✅ Status monitoring
- ✅ Log viewing
- ✅ Colored, friendly output
- ✅ Password masking
- ✅ Confirmation prompts
- ✅ Error handling

## Comparison with Manual Setup

| Task | Manual | With CLI |
|------|--------|----------|
| Initialize | Run script, set env vars | `ove init` |
| Remember credentials | Check script output | `ove config` |
| Start services | `cd tools/dev-cluster && docker compose up -d` | `ove start` |
| Check status | `docker compose ps` | `ove status` |
| View logs | `cd tools/dev-cluster && docker compose logs` | `ove logs` |

## License

Apache-2.0

