# @ove/studio-client

TypeScript client for Cheqd Studio API.

## OpenAPI Spec

The `swagger-api.json` file is the Cheqd Studio API OpenAPI specification. It's included in this package and used to generate the TypeScript client via Orval.

## Generating Client Code

**Note:** Generation is a separate step and should only be run when the OpenAPI spec changes. The generated files are committed to the repository.

```bash
pnpm generate
```

This generates TypeScript client code from the OpenAPI spec using Orval. The generated files are in `src/generated/`.

**Note:** Orval may show warnings about duplicate schema names in the OpenAPI spec. This is expected and the generated code still works correctly.

## Building

```bash
pnpm build
```

This compiles TypeScript to JavaScript. It does NOT regenerate the client code - use `pnpm generate` for that.

## Usage

```typescript
import { CheqdStudioClient } from '@ove/studio-client';

const client = new CheqdStudioClient({
  baseUrl: 'https://studio-api.cheqd.net',
  customerId: 'your-customer-id',
  apiKey: 'your-api-key'
});

// Or with OAuth token
const client = new CheqdStudioClient({
  baseUrl: 'https://studio-api.cheqd.net',
  customerId: 'your-customer-id',
  accessToken: 'your-access-token'
});
```
