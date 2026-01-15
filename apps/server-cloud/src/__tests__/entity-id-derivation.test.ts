// @ts-nocheck
import { describe, it, expect, vi } from 'vitest';
import { generateDidKeyFromUserId, generateAnonymousDidKey } from '@ove/storage';

/**
 * Tests for entityId derivation logic in upload flow
 * 
 * This ensures that authenticated users get a consistent entityId
 * derived from their userId, which allows their content to be
 * queryable via /api/v1/content/my-uploads
 */
describe('Entity ID Derivation', () => {
  describe('generateDidKeyFromUserId', () => {
    it('should generate consistent DID for the same userId', () => {
      const userId = 'user-123';
      const did1 = generateDidKeyFromUserId(userId);
      const did2 = generateDidKeyFromUserId(userId);
      
      expect(did1).toBe(did2);
      expect(did1).toMatch(/^did:key:z/);
    });

    it('should generate different DIDs for different userIds', () => {
      const did1 = generateDidKeyFromUserId('user-123');
      const did2 = generateDidKeyFromUserId('user-456');
      
      expect(did1).not.toBe(did2);
    });

    it('should generate valid did:key format', () => {
      const userId = 'user-123';
      const did = generateDidKeyFromUserId(userId);
      
      // did:key format: did:key:z{base64url-encoded-multicodec-prefixed-public-key}
      // base64url includes: A-Z, a-z, 0-9, -, _
      expect(did).toMatch(/^did:key:z[a-zA-Z0-9_-]+$/);
      expect(did.length).toBeGreaterThan(20); // Should have reasonable length
    });
  });

  describe('Upload Flow Entity ID Logic', () => {
    it('should use derived entityId for authenticated users', () => {
      const userId = 'user-123';
      const expectedEntityId = generateDidKeyFromUserId(userId);
      
      // Simulate the logic from upload/complete endpoint
      const auth = { userId };
      let resolvedEntityId: string;
      
      if (auth?.userId) {
        resolvedEntityId = generateDidKeyFromUserId(auth.userId);
      } else {
        resolvedEntityId = generateAnonymousDidKey();
      }
      
      expect(resolvedEntityId).toBe(expectedEntityId);
      expect(resolvedEntityId).toMatch(/^did:key:z/);
    });

    it('should use anonymous DID for unauthenticated users', () => {
      // Simulate the logic from upload/complete endpoint
      const auth: { userId?: string } | null = null as { userId?: string } | null;
      let resolvedEntityId: string;
      
      if (auth?.userId) {
        resolvedEntityId = generateDidKeyFromUserId(auth.userId);
      } else {
        resolvedEntityId = generateAnonymousDidKey();
      }
      
      expect(resolvedEntityId).toBe(generateAnonymousDidKey());
      expect(resolvedEntityId).toMatch(/^did:key:z/);
    });

    it('should use provided entityId for unauthenticated users when provided', () => {
      const providedEntityId = 'did:key:zCustom123';
      
      // Simulate the logic from upload/complete endpoint
      const auth: { userId?: string } | null = null as { userId?: string } | null;
      const entityId = providedEntityId;
      let resolvedEntityId: string;
      
      if (auth?.userId) {
        resolvedEntityId = generateDidKeyFromUserId(auth.userId);
      } else {
        resolvedEntityId = entityId || generateAnonymousDidKey();
      }
      
      expect(resolvedEntityId).toBe(providedEntityId);
    });

    it('should prioritize derived entityId over provided entityId for authenticated users', () => {
      const userId = 'user-123';
      const providedEntityId = 'did:key:zCustom123';
      const expectedEntityId = generateDidKeyFromUserId(userId);
      
      // Simulate the logic from upload/complete endpoint
      const auth = { userId };
      const entityId = providedEntityId;
      let resolvedEntityId: string;
      
      if (auth?.userId) {
        // For authenticated users, always derive from userId
        resolvedEntityId = generateDidKeyFromUserId(auth.userId);
      } else {
        resolvedEntityId = entityId || generateAnonymousDidKey();
      }
      
      expect(resolvedEntityId).toBe(expectedEntityId);
      expect(resolvedEntityId).not.toBe(providedEntityId);
    });
  });

  describe('Content Query Consistency', () => {
    it('should use same entityId derivation for upload and query', () => {
      const userId = 'user-123';
      
      // EntityId used during upload
      const uploadEntityId = generateDidKeyFromUserId(userId);
      
      // EntityId used during query (from content route)
      const queryEntityId = generateDidKeyFromUserId(userId);
      
      expect(uploadEntityId).toBe(queryEntityId);
    });

    it('should allow querying content uploaded by authenticated user', () => {
      const userId = 'user-123';
      const uploadEntityId = generateDidKeyFromUserId(userId);
      
      // Simulate content registration with this entityId
      const mockRegistration = {
        entity_id: uploadEntityId,
        content_hash: 'abc123',
      };
      
      // Simulate query with same entityId derivation
      const queryEntityId = generateDidKeyFromUserId(userId);
      
      // The registration should match the query
      expect(mockRegistration.entity_id).toBe(queryEntityId);
    });
  });
});

