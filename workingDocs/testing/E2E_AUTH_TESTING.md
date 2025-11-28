# End-to-End Test with Logto Authentication

This guide walks through testing the complete user flow including OAuth authentication.

## Prerequisites

1. **Start the cluster**:
```bash
cd /home/luke-nispel/apps/OpenVerifiable/open-verifiable-engine
pnpm cluster:up
```

2. **Wait for Logto to be ready** (30-60 seconds):
```bash
# Check Logto status
curl http://localhost:3001
# Should return HTML or redirect
```

## Step 1: Configure Logto Application

### Access Logto Admin Console
Open http://localhost:3002 in your browser

### Create Application
1. Click "Applications" → "Create Application"
2. Choose "Single Page App" (SPA)
3. Name: "Open Verifiable PUT"
4. Click "Create"

### Configure Redirect URIs
1. In the application settings, add:
   - **Redirect URI**: `http://localhost:5173/auth/callback`
   - **Post Sign-Out Redirect URI**: `http://localhost:5173`
2. Click "Save changes"

### Get Application Credentials
1. Copy the **App ID** (looks like: `abc123xyz`)
2. Copy the **App Secret** (if needed)

### Update Frontend Configuration
Create `apps/put-web/.env.local`:
```bash
VITE_LOGTO_APP_ID=<your-app-id-from-logto>
```

## Step 2: Start the Services

### Terminal 1: API Server
```bash
cd apps/server-cloud
pnpm dev
```

Wait for:
```
✓ Database schema initialized
✓ Server listening at http://0.0.0.0:3000
✓ Engine API running on port 3000
```

### Terminal 2: Frontend
```bash
cd apps/put-web
pnpm dev
```

Wait for:
```
  VITE v7.2.4  ready in XXX ms

  ➜  Local:   http://localhost:5173/
```

## Step 3: Test Anonymous Upload Flow

1. **Open** http://localhost:5173
2. **Verify** you see:
   - "Sign In with Logto" button (top right)
   - Drag & drop zone
   - Identity CTA banner
3. **Drag and drop** an image file
4. **Wait** for progress bar
5. **Verify** response shows:
   - ✅ Asset hash
   - ✅ Risk flags (c2pa_missing, device_unverified)
   - ✅ Trust points (~7)
6. **Click** "View Permalink"
7. **Verify** verification page loads

✅ **Anonymous flow working**

## Step 4: Test Authenticated Upload Flow

### Sign In
1. Click **"Sign In with Logto"** button
2. Logto will redirect to auth page (http://localhost:3001/sign-in)
3. **Create test account**:
   - Click "Create account" or "Sign up"
   - Enter email and password
   - Verify email (check console logs for verification code)
4. **Authorize** the application
5. You'll be redirected back to http://localhost:5173

### Verify Authenticated State
- ✅ "Sign Out" button visible (top right)
- ✅ "✓ Signed in" indicator
- ✅ Identity CTA banner hidden

### Upload as Authenticated User
1. **Upload** an image
2. **Verify** response includes:
   - Higher trust points (if implemented)
   - User's DID as entityId
3. **Check** API logs for JWT token being sent

✅ **Authenticated flow working**

## Step 5: Verify JWT Token Flow

### Check Network Tab
1. Open browser DevTools → Network tab
2. Upload a file
3. Find the `/ingest` request
4. Check headers:
   - Should include `Authorization: Bearer <token>` (if implemented)
   - Or `x-entity-id` header with user's DID

### Server-Side Verification
Check API logs (`apps/server-cloud`):
```
Should show:
  - User's Logto sub (subject ID)
  - JWT token validation (if implemented)
  - Entity ID from authenticated user
```

## Step 6: Test Sign Out
1. Click **"Sign Out"**
2. Verify redirected to http://localhost:5173
3. Verify "Sign In with Logto" button visible again

✅ **OAuth flow complete**

## Troubleshooting

### Logto Not Starting
```bash
# Check logs
docker logs dev-cluster-logto-1

# Restart
docker compose -f tools/dev-cluster/docker-compose.yml restart logto
```

### Redirect URI Mismatch
Error: "redirect_uri mismatch"
- **Fix**: Ensure `http://localhost:5173/auth/callback` is added in Logto admin

### CORS Errors
Error: "CORS policy blocked"
- **Fix**: Add frontend origin to Logto allowed origins:
  - Logto Admin → Applications → Your App → CORS Settings
  - Add `http://localhost:5173`

### App ID Not Found
Error: "Client not found"
- **Fix**: Update `apps/put-web/.env.local` with correct VITE_LOGTO_APP_ID

## Success Criteria

- [ ] Logto admin accessible (http://localhost:3002)
- [ ] Application created in Logto
- [ ] Frontend shows "Sign In" button
- [ ] OAuth redirect to Logto works
- [ ] User can create account
- [ ] Redirect back to frontend works
- [ ] Authenticated state persists
- [ ] Upload works in both anonymous and authenticated modes
- [ ] Sign out works

## Next Steps

Once authentication flow is verified:
- Implement JWT token validation in API server (Epic 2)
- Add user-specific entity IDs
- Implement permission-based features
- Add user dashboard/profile pages


