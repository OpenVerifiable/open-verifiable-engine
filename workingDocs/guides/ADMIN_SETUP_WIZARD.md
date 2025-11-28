# Admin Setup - DEPRECATED

**⚠️ This document describes the old UI-based setup wizard which has been removed.**

## Current Approach (Recommended)

Use the automated setup script instead:

```bash
./scripts/reset-and-provision.sh
```

This script:
- ✅ Resets the entire database
- ✅ Provisions Logto with admin account
- ✅ Creates engine tables
- ✅ Completes in ~1 minute
- ✅ No manual steps required

**Default credentials created:**
- Username: `admin`
- Password: `admin123`
- Admin Console: http://localhost:3002

## Documentation

See the following for current setup instructions:

- **Quick Start**: `QUICK_START.md`
- **Script Documentation**: `scripts/README.md`
- **Full Details**: `ENGINE_RESET_AND_PROVISIONING.md`

## History

### What Was the Wizard?

The `AdminSetupWizard` was a React component that appeared in the frontend application when Logto wasn't configured. It guided users through:

1. Opening Logto Admin Console
2. Creating a SPA application
3. Configuring redirect URIs
4. Copying the App ID
5. Saving it to `.env.local`

### Why Was It Removed?

The automated script (`reset-and-provision.sh`) provides a better developer experience:

| Old Wizard | New Script |
|------------|------------|
| UI-based (requires frontend running) | CLI-based (works independently) |
| 6 manual steps | Zero manual steps |
| ~5-10 minutes | ~1 minute |
| Requires user interaction | Fully automated |
| Frontend only | Full stack reset |

The wizard also couldn't:
- Reset the database
- Create the admin user
- Initialize engine tables
- Work in headless/CI environments

### Migration Path

If you were using the wizard:

**Old approach:**
1. Start frontend
2. See wizard
3. Follow 6 steps manually
4. Create `.env.local`
5. Restart frontend

**New approach:**
```bash
# One command does everything
./scripts/reset-and-provision.sh

# Then just create your SPA app in Logto admin
# and add the App ID to apps/put-web/.env.local
```

## Files Removed

- `apps/put-web/src/components/AdminSetupWizard.tsx` - Deleted
- Import removed from `apps/put-web/src/pages/UploadPage.tsx`

## Future Direction

For Epic 2+ (Tenant Access Policies), setup will be even more streamlined:
- Docker Compose will set environment variables
- Multiple tenants can be provisioned programmatically
- CI/CD pipelines can use the script
- Production deployments use infrastructure-as-code

---

**Bottom line:** Use `./scripts/reset-and-provision.sh` for setup. The wizard is gone and won't be coming back.
