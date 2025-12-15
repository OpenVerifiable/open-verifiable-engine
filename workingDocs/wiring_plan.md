# Wiring C2PA Signing & Anchoring

To fully integrate the C2PA signing workflow into the application, we need to:

1.  **Update Engine**: Expose a method to retrieve stored assets by hash.
2.  **Update Signing Route**: Use the asset hash to retrieve the file from storage, instead of expecting a local file path.
3.  **Update UI**: Call the signing API with the asset hash returned from ingestion.

## 1. Update `packages/ove-engine-core/src/index.ts`

Add a `getAsset` method to the `Engine` class.

```typescript
  // Add to Engine class
  async getAsset(hash: string): Promise<Buffer | null> {
    try {
      return await this.storage.get(`assets/${hash}`);
    } catch (error) {
      return null;
    }
  }
```

## 2. Update `apps/server-cloud/src/routes/signing.ts`

Update the route handler to:
- Accept `assetHash` in the body.
- Inject the `Engine` instance.
- Retrieve the asset buffer using `engine.getAsset(assetHash)`.

```typescript
// Register function signature update
export async function registerSigningRoutes(
  fastify: FastifyInstance,
  engine: Engine, // Add engine
  serviceDid: string,
  studioClient?: CheqdStudioClient
) {
  // ... setup ...

  fastify.post('/api/v1/c2pa/sign', async (request, reply) => {
    // ... check signer ...

    const { assetHash, mimeType, manifest } = request.body as any;

    // Get asset from storage
    const assetBuffer = await engine.getAsset(assetHash);
    if (!assetBuffer) {
      return reply.status(404).send({ error: 'Asset not found' });
    }

    // Sign
    const result = await AssetProcessor.signAsset({
      asset: { buffer: assetBuffer, mimeType },
      signer,
      manifestOptions: manifest
    });

    // ... anchor & return ...
  });
}
```

## 3. Update `apps/server-cloud/src/server.ts`

Pass the `engine` instance when registering the signing routes.

```typescript
await registerSigningRoutes(fastify, engine, serviceDid, studioClient);
```

## 4. Update `apps/put-web/src/pages/UploadPage.tsx`

Update `C2paSignPanel` to call the real API using the `uploadHash`.

```typescript
  const handleSign = async () => {
    // ...
    const response = await fetch(`${baseUrl}/api/v1/c2pa/sign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        assetHash: uploadHash, // Use the hash from ingestion
        mimeType: file.type,
        manifest: {
          title: file.name,
          // ...
        }
      })
    });
    // ... handle response ...
  };
```









