# Building Native Modules for Credo Integration

This guide helps you build the native Node.js modules required for Credo's Askar wallet.

## Prerequisites

1. **Build Tools** (already installed):
   - `build-essential` - C++ compiler and build tools
   - `python3` - Required by node-gyp

2. **Node.js Version**:
   - Current: Node.js v25.2.1
   - **Note**: Node.js v25 is very new. Native modules may need to be rebuilt.
   - **Alternative**: Consider using Node.js v22 LTS for better compatibility

## Building Native Modules

### Option 1: Rebuild via pnpm (Recommended)

```bash
cd /home/luke-nispel/apps/OpenVerifiable/open-verifiable-engine

# Clean and rebuild all native modules
pnpm install --force

# Or rebuild specific package
pnpm rebuild --filter @ove/vc
```

### Option 2: Manual Build

If pnpm rebuild doesn't work, try building the native modules directly:

```bash
cd /home/luke-nispel/apps/OpenVerifiable/open-verifiable-engine

# Install node-gyp globally if needed
npm install -g node-gyp

# Navigate to the package with native dependencies
cd node_modules/@hyperledger/aries-askar-nodejs

# Rebuild
node-gyp rebuild
```

### Option 3: Use Node.js v22 LTS (Recommended for Native Modules)

**Node.js v25.2.1 is very new and native modules may not have prebuilt binaries for it.**

If native modules fail to build on Node.js v25, use Node.js v22 LTS:

```bash
# Install nvm if not already installed
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash
source ~/.bashrc

# Install and use Node.js v22
nvm install 22
nvm use 22

# Verify version
node --version  # Should show v22.x.x

# Clean and reinstall
cd /home/luke-nispel/apps/OpenVerifiable/open-verifiable-engine
rm -rf node_modules
pnpm install
```

**Note**: After switching Node versions, you MUST do a clean reinstall (`rm -rf node_modules && pnpm install`) because native modules are compiled for specific Node.js versions.

## Verifying the Build

After rebuilding, verify the native modules are working:

```bash
# Test the Credo agent initialization
cd packages/ove-vc
pnpm generate-cred-def-dev  # This should work without native modules

# For full test (requires native modules):
pnpm generate-cred-def  # Should complete without "No native build found" error
```

## Troubleshooting

### Error: "No native build was found"

This means the native modules weren't built for your Node.js version. Solutions:

1. **Rebuild**: Run `pnpm rebuild` or `pnpm install --force`
2. **Check Node version**: Ensure you're using a supported version (v18, v20, or v22)
3. **Check build tools**: Ensure `build-essential` and `python3` are installed

### Error: "node-gyp rebuild failed"

1. Check Python version: `python3 --version` (should be 3.x)
2. Install missing dependencies: `sudo apt-get install -y build-essential python3`
3. Clear cache: `rm -rf ~/.node-gyp`
4. Try again: `pnpm install --force`

## Next Steps

Once native modules are built:

1. **Start the server**: `pnpm start` (from root)
2. **Check logs**: Look for `✅ Credo agent initialized for VP-based API keys`
3. **Test API**: `POST /api-keys/issue-credential` should return a credential offer

