import { defineConfig } from 'orval';

// Note: The OpenAPI spec has some duplicate schema names that orval cannot handle.
// For now, we'll generate what we can. The auto-proxy routes will work without
// the generated client, but having types is still useful.
// TODO: Fix duplicate "CredentialStatusUnencryptedResultResourceMetadata" in cheqd-studio spec

export default defineConfig({
  'studio-client': {
    input: {
      target: './swagger-api.json',
    },
    output: {
      mode: 'tags-split',
      target: 'src/generated/client',
      schemas: 'src/generated/models',
      client: 'fetch',
      clean: true,
      prettier: true,
      override: {
        mutator: {
          path: 'src/api/mutator.ts',
          name: 'customInstance',
        },
        useTypeOverInterfaces: true,
        // Skip problematic operations/schemas if needed
        operations: {},
      },
    },
    // Continue on errors - we'll get partial generation
    error: 'warn',
  },
});

