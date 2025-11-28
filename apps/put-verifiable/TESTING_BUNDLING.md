# Bundling and Module Resolution Tests

## Overview

This document describes the test suite created to catch bundling and module resolution errors, specifically the `_interopRequireDefault2 is not a function` error that can occur with Vite and MUI.

## Test Files

### 1. `src/__tests__/vite-bundling.test.ts`

**Purpose**: Tests that critical dependencies can be imported without bundling errors.

**What it catches**:
- `_interopRequireDefault2 is not a function` errors
- CommonJS/ESM interop issues
- MUI Material bundling problems
- MUI System import errors (where the error was occurring)

**Key Tests**:
- ✅ MUI Material imports
- ✅ MUI System imports
- ✅ Emotion package imports
- ✅ Workspace package imports
- ✅ Theme creation (integration test)
- ✅ Component imports
- ✅ React/ReactDOM imports

### 2. `src/__tests__/module-resolution.test.ts`

**Purpose**: Tests that module resolution works correctly for workspace packages and JSON imports.

**What it catches**:
- Path resolution errors
- JSON import failures
- Workspace package resolution issues
- TypeScript file imports from workspace packages

**Key Tests**:
- ✅ JSON file imports from mock-registry
- ✅ TypeScript file imports from workspace packages
- ✅ Core package exports

### 3. `src/__tests__/runtime-integration.test.tsx`

**Purpose**: Tests that components actually render in a browser-like environment.

**What it catches**:
- Runtime bundling errors
- Component rendering failures
- Theme provider issues
- Integration problems between packages

**Key Tests**:
- ✅ MUI ThemeProvider rendering
- ✅ MUI Button rendering
- ✅ Mock registry resolver usage

## How to Run

```bash
# Run all tests
pnpm test

# Run only bundling tests
pnpm test vite-bundling

# Run only module resolution tests
pnpm test module-resolution

# Run only runtime integration tests
pnpm test runtime-integration

# Watch mode
pnpm test:watch
```

## Fixes Applied

### 1. Vite Configuration (`vite.config.ts`)

Added MUI packages to `optimizeDeps.include`:
```typescript
optimizeDeps: {
  include: [
    '@open-verifiable/mock-registry',
    '@open-verifiable/core',
    'react',
    'react-dom',
    '@mui/material',
    '@mui/icons-material',
    '@mui/system',  // This was missing!
    '@emotion/react',
    '@emotion/styled',
  ],
  esbuildOptions: {
    target: 'es2020',  // Ensures proper CommonJS interop
  },
}
```

### 2. Package.json Updates

Updated workspace packages to point to source files for development:
- `@open-verifiable/mock-registry`: Points to `src/index.ts`
- `@open-verifiable/core`: Points to `src/index.ts`

### 3. Vite Aliases

Added aliases to resolve workspace packages:
```typescript
resolve: {
  alias: {
    '@open-verifiable/mock-registry': resolve(__dirname, '../../packages/mock-registry/src'),
    '@open-verifiable/core': resolve(__dirname, '../../packages/ove-dlr-core/src'),
  },
}
```

## Prevention Strategy

1. **Automated Testing**: These tests run in CI/CD to catch bundling issues early
2. **Pre-commit Hooks**: Consider adding these tests to pre-commit hooks
3. **Dependency Updates**: When updating dependencies, run these tests to ensure compatibility
4. **Vite Cache**: Clear Vite cache (`rm -rf node_modules/.vite`) when encountering bundling issues

## Common Issues and Solutions

### Issue: `_interopRequireDefault2 is not a function`

**Cause**: Vite not properly pre-bundling CommonJS dependencies

**Solution**:
1. Add the package to `optimizeDeps.include`
2. Clear Vite cache: `rm -rf node_modules/.vite`
3. Restart dev server

### Issue: Module resolution errors

**Cause**: Workspace packages not properly configured

**Solution**:
1. Check package.json `main` and `exports` fields
2. Verify Vite aliases are correct
3. Ensure source files exist at the specified paths

### Issue: `Failed to resolve import "@mui/system"`

**Cause**: `@mui/system` is a transitive dependency but Vite/optimizeDeps needs to resolve it directly.

**Solution**:
1. Install `@mui/system` as a direct dependency:
   ```bash
   pnpm add @mui/system
   ```
2. Ensure it's in `optimizeDeps.include` in `vite.config.ts`.

### Issue: JSON import failures

**Cause**: Path resolution issues with workspace packages

**Solution**:
1. Update imports to use correct paths (without `/src` if alias points to src)
2. Verify JSON files are in the `files` array in package.json

## Future Improvements

1. **E2E Tests**: Add Playwright/Cypress tests to catch runtime errors in actual browser
2. **Bundle Size Tests**: Monitor bundle size to catch unexpected increases
3. **Performance Tests**: Ensure bundling doesn't degrade performance
4. **Dependency Audit**: Regular audits of dependency compatibility

