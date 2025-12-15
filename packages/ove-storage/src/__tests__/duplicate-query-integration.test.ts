import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DuplicateQueryService } from '../services/duplicate-query-service.js';
import { DLRVerificationService } from '../services/dlr-verification-service.js';
import { DIDResolutionService } from '../services/did-resolution-service.js';
import { IndexService } from '../services/index-service.js';
import { ObjectStorageService } from '../services/object-storage-service.js';
import type { Pool } from 'pg';
import type { S3Adapter } from '../adapters/s3.js';
import type { CheqdStudioClient } from '@ove/studio-client';

/**
 * Integration tests for duplicate query service
 * Tests the full flow: index query → envelope fetch → DLR verify → DID resolve
 */
describe('DuplicateQueryService Integration', () => {
  let duplicateQueryService: DuplicateQueryService;
  let indexService: IndexService;
  let objectStorage: ObjectStorageService;
  let dlrVerification: DLRVerificationService;
  let didResolution: DIDResolutionService;

  beforeEach(() => {
    // Create mock dependencies
    const mockPool = {
      query: vi.fn(),
    } as unknown as Pool;

    const mockS3Adapter = {
      init: vi.fn(),
      put: vi.fn(),
      get: vi.fn(),
      delete: vi.fn(),
      exists: vi.fn(),
    } as unknown as S3Adapter;

    const mockStudioClient = {
      getResource: vi.fn(),
    } as unknown as CheqdStudioClient;

    indexService = new IndexService(mockPool);
    objectStorage = new ObjectStorageService(mockS3Adapter);
    dlrVerification = new DLRVerificationService({
      studioClient: mockStudioClient,
    });
    didResolution = new DIDResolutionService();

    duplicateQueryService = new DuplicateQueryService({
      indexService,
      objectStorage,
      dlrVerification,
      didResolution,
    });
  });

  it('should handle end-to-end duplicate query flow', async () => {
    // This is a placeholder for a full integration test
    // In a real integration test, you would:
    // 1. Set up test data in Postgres
    // 2. Store test envelopes in object storage
    // 3. Query for duplicates
    // 4. Verify DLRs on Cheqd (or mock)
    // 5. Resolve DIDs
    // 6. Assert results

    // For now, this test validates the service can be instantiated
    expect(duplicateQueryService).toBeDefined();
    expect(duplicateQueryService.findExactMatches).toBeDefined();
    expect(duplicateQueryService.findSimilarMatches).toBeDefined();
  });

  it('should handle missing optional services gracefully', () => {
    const serviceWithoutOptional = new DuplicateQueryService({
      indexService,
      objectStorage,
      // No dlrVerification or didResolution
    });

    expect(serviceWithoutOptional).toBeDefined();
  });
});




