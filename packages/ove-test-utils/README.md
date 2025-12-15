# @ove/test-utils

Shared testing utilities for Open Verifiable Engine packages.

## Purpose

This package provides standardized test configuration and utilities that all packages can use, eliminating the need for long relative path imports and ensuring consistency across the monorepo.

## Usage

### Standard Test Configuration

Import and extend the standard test config in your `vitest.config.ts`:

```typescript
import { defineConfig } from 'vitest/config';
import { standardTestConfig } from '@ove/test-utils';

export default defineConfig({
  ...standardTestConfig,
  // Add package-specific overrides if needed
  test: {
    ...standardTestConfig.test,
    // Custom settings
  }
});
```

### Coverage Thresholds

Use the standard thresholds:

```typescript
import { standardCoverageThresholds } from '@ove/test-utils';

// In vitest.config.ts
coverage: {
  thresholds: standardCoverageThresholds
}
```

## How It Works

Vitest automatically handles test validation:
- If tests fail, coverage generation is skipped
- Coverage thresholds are enforced automatically
- No need for separate validation scripts

## Installation

This package is part of the workspace and available to all packages via:

```json
{
  "devDependencies": {
    "@ove/test-utils": "workspace:*"
  }
}
```














