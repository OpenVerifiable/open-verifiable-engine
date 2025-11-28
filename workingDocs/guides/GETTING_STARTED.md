# Getting Started with Open Verifiable Engine

**Choose your setup method**: CLI (recommended) or Scripts (manual)

---

## 🚀 Method 1: CLI Setup (Recommended)

The `ove` CLI provides the easiest way to manage the engine.

### Quick Start (3 Steps)

#### 1. Setup the Engine

```bash
# Install CLI dependencies
npm run setup

# Link CLI globally (or use ./ove)
cd packages/ove-cli && npm link
```

#### 2. Initialize the Engine

```bash
# Interactive setup
ove init

# Or with defaults
ove init --skip-prompts
```

**What this does:**
- ✅ Resets database
- ✅ Provisions Logto with your admin credentials
- ✅ Creates SPA application
- ✅ Initializes engine tables
- ✅ Saves configuration

**You'll be prompted for:**
- Admin username (default: `admin`)
- Admin password (default: `admin123`)

**Your credentials are saved** and can be viewed anytime with `ove config`

#### 3. Start the Engine

```bash
# Start all Docker services
ove start

# Check everything is running
ove status
```

**That's it!** Your engine is now running. 🎉

### Access the Application

**Start the frontend and backend:**

```bash
# Terminal 1 - Backend
cd apps/server-cloud
npm run dev

# Terminal 2 - Frontend
cd apps/put-web
npm run dev
```

**Visit**: http://localhost:5173

---

## 🔧 Method 2: Script-Based Setup (Alternative)

If you prefer direct script control:

### One-Command Setup

```bash
./scripts/reset-and-provision.sh
```

**Credentials created:**
- Username: `admin`
- Password: `admin123`
- Admin Console: http://localhost:3002

### Manual Steps

#### 1. Create SPA Application

1. Visit http://localhost:3002
2. Log in with `admin` / `admin123`
3. Go to **Applications** → **Create Application**
4. Select **Single Page App**
5. Configure:
   - Redirect URI: `http://localhost:5173/auth/callback`
   - Post Sign-Out URI: `http://localhost:5173`
6. Copy the **App ID**

#### 2. Configure Frontend

Create `apps/put-web/.env.local`:
```env
VITE_LOGTO_APP_ID=<your-app-id-from-step-1>
```

#### 3. Start Development

**Terminal 1 - Backend:**
```bash
cd apps/server-cloud
npm run dev
```

**Terminal 2 - Frontend:**
```bash
cd apps/put-web
npm run dev
```

---

## 📱 Service URLs

Once started, you can access:

| Service | URL | Purpose |
|---------|-----|---------|
| Frontend | http://localhost:5173 | Upload & verify files |
| Logto Admin | http://localhost:3002 | Manage users & auth |
| Logto Core | http://localhost:3001 | Auth endpoint |
| Backend API | http://localhost:3000 | Engine API |
| Cheqd Studio | http://localhost:3003 | VC signing |
| PostgreSQL | localhost:5432 | Database |
| SeaweedFS S3 | http://localhost:8333 | Object storage |

---

## 🎯 Daily Workflow

### Morning - Start Development

```bash
# Start everything (CLI)
ove start

# Or manually
cd tools/dev-cluster
docker compose up -d

# Check status
ove status

# Start apps in separate terminals
cd apps/server-cloud && npm run dev  # Terminal 1
cd apps/put-web && npm run dev       # Terminal 2
```

### During Development

```bash
# View logs (CLI)
ove logs -f logto
ove logs postgres

# Or manually
cd tools/dev-cluster
docker compose logs -f logto

# Check status
ove status

# View your credentials
ove config
ove config --show-password
```

### Evening - Shutdown

```bash
# Stop services (CLI)
ove stop

# Or manually
cd tools/dev-cluster
docker compose down
```

### When You Need to Reset

```bash
# Reset everything (CLI)
ove reset

# Or re-initialize
ove init

# Or manually
./scripts/reset-and-provision.sh
```

---

## 🔧 OVE CLI Commands

```bash
ove init          # Initialize/reset engine
ove start          # Start Docker services
ove stop           # Stop Docker services
ove status         # Show status & credentials
ove config         # View configuration
ove logs [svc]      # View logs
ove reset          # Reset with confirmation
ove connector      # Setup social connectors
ove auth login     # Authenticate and get AccessCredential
ove auth status    # Show authentication status
ove --help         # Show all commands
```

---

## 🎨 Social Connectors (Optional)

Add social sign-in (Google, GitHub, etc.):

```bash
# Via CLI
ove connector

# Or manually
./scripts/setup-connectors.sh
```

Follow the interactive prompts for each provider.

---

## ❓ Common Tasks

### I forgot my admin password

```bash
ove config --show-password
```

### Services won't start

```bash
# Check what's wrong
ove status

# View logs
ove logs

# Try restarting
ove stop
ove start
```

### I want to change admin credentials

```bash
# Reset with new credentials
ove init
# Enter new username/password when prompted
```

### View live logs

```bash
ove logs -f        # All services
ove logs -f logto  # Specific service
```

### Custom Admin Credentials (Script Method)

```bash
LOGTO_ADMIN_USERNAME=myuser \
LOGTO_ADMIN_PASSWORD=mypass \
./scripts/reset-and-provision.sh
```

---

## 🆘 Troubleshooting

### "Docker not running"

```bash
# Check Docker
docker ps

# Start Docker service
sudo systemctl start docker  # Linux
# Or start Docker Desktop      # Mac/Windows
```

### "Port already in use"

```bash
# Find what's using the port
sudo lsof -i :5432  # PostgreSQL
sudo lsof -i :3001  # Logto

# Stop the conflicting service or change ports in docker-compose.yml
```

### "Command not found: ove"

```bash
# Link the CLI globally
cd packages/ove-cli
npm link

# Or use directly
./ove --help
```

### Script Fails

```bash
# Check if jq is installed
which jq || sudo apt install jq

# Check Docker is running
docker ps

# View detailed logs
cd tools/dev-cluster
docker compose logs
```

### Logto Not Accessible

```bash
# Check Logto logs
cd tools/dev-cluster
docker compose logs logto

# Restart Logto
docker compose restart logto
```

---

## 🔐 Security

Your credentials are stored in `.ove-config.json` at the engine root.

**For production:**
- Use strong passwords
- Don't commit `.ove-config.json` (it's in `.gitignore`)
- Rotate credentials regularly
- Use environment variables in CI/CD

---

## 📚 Learn More

- **Full Documentation**: `README.md` (root)
- **CLI Reference**: `packages/ove-cli/README.md`
- **Architecture**: `governance/adrs/`
- **Roadmap**: `workingDocs/roadmaps/ROADMAP.md`

---

## 🎯 What Makes This Special

**Before OVE CLI:**
- Run scripts manually
- Remember long commands
- Forget credentials
- Multiple steps to start

**With OVE CLI:**
- One command: `ove init`
- One command: `ove start`
- Always know your credentials: `ove config`
- Everything managed in one place

---

**Ready to build verifiable content!** 🚀

Start with: `ove init`
