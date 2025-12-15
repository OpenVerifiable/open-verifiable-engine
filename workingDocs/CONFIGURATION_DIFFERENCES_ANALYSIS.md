# Configuration Differences Analysis
## `put-verifiable` vs `open-verifiable-did-linked-website-renderer` (DLR)

This document analyzes the configuration differences that caused build and runtime issues when the DLR code was integrated into the `open-verifiable-engine` monorepo.

---

## 1. TypeScript Configuration (`tsconfig.base.json`)

### Root Cause: Module Resolution Strategy Mismatch

#### `open-verifiable-engine/tsconfig.base.json`
```json
{
  "module": "NodeNext",
  "moduleResolution": "NodeNext"
}
```

**Characteristics:**
- **Strict Node.js ESM compliance**: Requires explicit file extensions (`.js`, `.ts`) in imports
- **Enforces `package.json` exports**: Strictly adheres to the `exports` field in package.json
- **No implicit resolution**: Won't fall back to `main`/`module` fields if `exports` is missing
- **Designed for Node.js runtime**: Optimized for server-side and tooling environments

#### `open-verifiable-did-linked-website-renderer/tsconfig.base.json`
```json
{
  "module": "ESNext",
  "moduleResolution": "Bundler"
}
```

**Characteristics:**
- **Bundler-friendly**: Designed for Vite, Webpack, etc.
- **Lenient resolution**: Allows implicit extensions and fallback to `main`/`module` fields
- **Forgiving with exports**: Works even without proper `exports` configuration
- **Designed for browser bundling**: Optimized for client-side applications

### Impact
The DLR packages were configured for a **Bundler** environment but moved into a **NodeNext** environment. This exposed missing `exports` fields and required explicit source file aliases.

---

## 2. Package.json Exports Configuration

### `open-verifiable-engine` Packages (After Migration)

#### `packages/mock-registry/package.json`
```json
{
  "main": "./src/index.ts",
  "module": "./src/index.ts",
  "types": "./src/index.ts",
  "exports": {
    ".": {
      "import": "./src/index.ts",
      "types": "./src/index.ts"
    },
    "./src/data/*": "./src/data/*"
  }
}
```

**Key Features:**
- ✅ Has `exports` field (required by `NodeNext`)
- ✅ Points to source files (`src/index.ts`) for development
- ✅ Includes subpath exports for data files

#### `packages/ove-dlr-core/package.json`
```json
{
  "main": "./src/index.ts",
  "module": "./src/index.ts",
  "types": "./src/index.ts",
  "exports": {
    ".": {
      "import": "./src/index.ts",
      "types": "./src/index.ts"
    }
  }
}
```

**Key Features:**
- ✅ Has `exports` field
- ✅ Points to source files for development

### Original DLR Packages

#### `packages/core/package.json` (Original)
```json
{
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  // NO exports field
}
```

#### `packages/mock-registry/package.json` (Original)
```json
{
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  // NO exports field
}
```

**Key Issues:**
- ❌ **Missing `exports` field**: Not required in `Bundler` mode, but required in `NodeNext`
- ❌ **Points to `dist/`**: Assumes pre-built artifacts exist
- ❌ **No source fallback**: Can't resolve during development without builds

### Impact
When moved to the engine repo, the missing `exports` fields caused TypeScript and Vite to fail resolving workspace packages. The `NodeNext` resolution strategy requires explicit `exports` configuration.

---

## 3. Vite Configuration

### `put-verifiable/vite.config.ts` (Heavily Patched)
```typescript
import commonjs from 'vite-plugin-commonjs';

export default defineConfig({
  plugins: [
    react(),
    commonjs(), // ← Added to handle CJS/ESM interop
  ],
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
      // ← Manual aliases to bypass missing dist builds
      '@open-verifiable/mock-registry': resolve(__dirname, '../../packages/mock-registry/src'),
      '@open-verifiable/core': resolve(__dirname, '../../packages/ove-dlr-core/src'),
      // ← Explicit MUI styles alias to avoid interop issues
      '@mui/material/styles': resolve(__dirname, 'node_modules/@mui/material/styles/index.js'),
    },
    conditions: ['import', 'module', 'browser', 'default'],
  },
  optimizeDeps: {
    include: [
      '@open-verifiable/mock-registry',
      '@open-verifiable/core',
      'react',
      'react-dom',
      '@mui/material',
      '@mui/icons-material',
      '@mui/system', // ← Explicitly included (was causing _interopRequireDefault2 error)
      '@emotion/react',
      '@emotion/styled',
    ],
    esbuildOptions: {
      target: 'es2020',
    },
  },
});
```

**Why These Patches Were Needed:**
1. **`commonjs()` plugin**: Required because `@mui/system` and other transitive deps were CommonJS, causing `_interopRequireDefault2` errors
2. **Manual aliases**: Bypass the `NodeNext` requirement for `exports` by pointing directly to source files
3. **`optimizeDeps.include`**: Force Vite to pre-bundle `@mui/system` which was hidden deep in `node_modules` and missed during optimization
4. **MUI styles alias**: Explicit resolution to avoid CJS/ESM interop failures

### `open-verifiable-did-linked-website-renderer/packages/webapp/vite.config.ts` (Original)
```typescript
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
    },
  },
  // No optimizeDeps, no commonjs plugin, no workspace aliases
});
```

**Why It Worked:**
- `moduleResolution: Bundler` allowed Vite to naturally traverse workspace dependencies
- No strict `exports` requirement meant packages resolved via `main`/`module` fields
- Bundler mode is more forgiving with transitive dependencies
- `@mui/system` was automatically discovered and handled

### Impact
The original DLR Vite config was minimal because the bundler-friendly TypeScript config handled everything. In the engine repo, the strict `NodeNext` config required extensive Vite patches to work around resolution and interop issues.

---

## 4. Dependencies

### `put-verifiable/package.json`
```json
{
  "dependencies": {
    "@mui/system": "^7.3.5", // ← Explicitly listed
    "vite-plugin-commonjs": "^0.10.4" // ← Added for CJS interop
  }
}
```

### `open-verifiable-did-linked-website-renderer/packages/webapp/package.json`
```json
{
  "dependencies": {
    // @mui/system NOT explicitly listed (transitive dependency)
    // vite-plugin-commonjs NOT present
  }
}
```

**Why This Matters:**
- `@mui/system` was a transitive dependency of `@mui/material` in the DLR
- In the engine repo, Vite's pre-bundling missed it because it was deep in `node_modules`
- The `NodeNext` + strict resolution exposed this hidden dependency
- Explicitly listing it and adding `commonjs()` plugin fixed the `_interopRequireDefault2` error

---

## 5. TypeScript Project-Specific Configs

### Both Projects Use Similar Overrides
Both `put-verifiable` and DLR `webapp` override the base config with:
```json
{
  "module": "ESNext",
  "moduleResolution": "bundler"
}
```

**Why This Works:**
- The app-level config overrides the base `NodeNext` setting
- This allows the app to use bundler-friendly resolution while packages use `NodeNext`
- However, the app still needs Vite patches because it imports workspace packages that follow `NodeNext` rules

---

## Summary: Root Causes

### Primary Issue: Environment Strictness Mismatch

The DLR was designed for a **lenient Bundler environment** but was moved into a **strict NodeNext environment**. This exposed:

1. **Missing `exports` fields**: Required by `NodeNext`, optional in `Bundler`
2. **Transitive dependency issues**: `@mui/system` was hidden and missed by Vite's optimization
3. **CJS/ESM interop failures**: CommonJS dependencies needed explicit handling
4. **Workspace package resolution**: Required manual aliases to bypass missing builds

### Why It Worked in DLR Repo

- `moduleResolution: Bundler` is forgiving with package exports
- Vite naturally handles workspace packages in bundler mode
- Transitive dependencies are automatically discovered
- No strict `exports` requirement

### Why It Failed in Engine Repo

- `moduleResolution: NodeNext` requires explicit `exports` fields
- Vite's pre-bundling missed deep transitive deps
- CommonJS interop needed explicit plugin support
- Workspace packages needed source file aliases

### Solution Applied

1. ✅ Added `exports` fields to workspace packages
2. ✅ Added `vite-plugin-commonjs` for CJS interop
3. ✅ Added manual aliases for workspace packages
4. ✅ Explicitly included `@mui/system` in `optimizeDeps`
5. ✅ Added MUI styles alias to avoid interop issues

---

## Recommendations

### Short-term (Current State)
The current patches work but are fragile. Consider:

1. **Build workspace packages**: Generate `dist/` artifacts so `exports` can point to built files
2. **Standardize on one resolution strategy**: Either make everything `Bundler` or ensure all packages have proper `exports`

### Long-term (Ideal State)
1. **Unified module resolution**: Choose either `NodeNext` (for Node.js packages) or `Bundler` (for browser apps) consistently
2. **Proper package builds**: All workspace packages should have build scripts and `dist/` outputs
3. **Explicit dependencies**: List all transitive deps that cause interop issues
4. **Minimal Vite config**: With proper package configuration, Vite should work with minimal patches








