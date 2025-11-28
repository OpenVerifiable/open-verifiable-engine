# ADR 005: Storage Abstraction Pattern

**Status**: Accepted  
**Date**: 2025-11-22  
**Deciders**: Core Engineering Team  

## Context

The Open Verifiable Engine must run in diverse environments:
- **Cloud**: AWS S3, MinIO, SeaweedFS
- **Desktop**: Local filesystem
- **Mobile**: Device storage or cloud sync
- **Databases**: Postgres (cloud/cluster), SQLite (desktop/mobile)

Hard-coding storage implementations would make the engine inflexible and difficult to test.

## Decision

We define **storage interfaces** (`IStorageProvider`, `ITrustStore`) and implement **adapters** for each backend.

### Interface Definitions:
```typescript
export interface IStorageProvider {
  put(key: string, data: Buffer | Readable): Promise<void>;
  get(key: string): Promise<Buffer | Readable>;
}

export interface ITrustStore {
  saveRecord(record: TrustRecord): Promise<void>;
  getRecord(hash: string): Promise<TrustRecord | null>;
}
```

### Adapter Implementations:
- **S3Adapter**: Uses `@aws-sdk/client-s3` (v3) to interact with S3-compatible storage (SeaweedFS, MinIO).
- **PostgresAdapter**: Uses `pg` to store TrustRecords as JSONB in Postgres.
- **Future**: `FilesystemAdapter`, `SQLiteAdapter`, `IPFSAdapter`.

### Dependency Injection:
The `Engine` class accepts adapters via constructor:
```typescript
const s3 = new S3Adapter({ endpoint: '...', bucket: '...' });
const db = new PostgresAdapter('postgres://...');
const engine = new Engine(s3, db);
```

This allows runtime selection of storage backends without changing core logic.

## Consequences

### Positive:
- **Testability**: Mocks can replace real adapters in tests.
- **Portability**: The same engine code runs on cloud, desktop, and mobile.
- **Community Swapping**: Teams can implement custom adapters (e.g., IPFS, Arweave) without forking the engine.

### Negative:
- **Abstraction Cost**: Lowest-common-denominator API may not expose provider-specific features.
- **Migration Complexity**: Switching storage backends requires data migration.

## Alternatives Considered

1. **Direct Imports (Rejected)**: Would couple the engine to specific storage libraries.
2. **Plugin System (Deferred)**: Full plugin architecture is planned for Epic 10, but adapters are sufficient for Epic 1.

## References
- Hexagonal Architecture: https://alistair.cockburn.us/hexagonal-architecture/
- OriginVault Storage Service: `ov-content-manager/packages/ov-storage/src/app/services/storageService.ts`



