import { describe, it, expect } from 'vitest';
import { TrustRecordSchema } from '../schemas.js';

describe('TrustRecordSchema', () => {
  it('should validate a valid TrustRecord', () => {
    const validRecord = {
      id: '123e4567-e89b-12d3-a456-426614174000',
      assetHash: 'test_hash',
      entityId: 'test_entity_id',
      metadata: { key: 'value' },
      c2paSummary: { hasManifest: true },
      pouVcId: 'vc_id',
      encryptedData: 'encrypted_string'
    };
    const result = TrustRecordSchema.safeParse(validRecord);
    expect(result.success).toBe(true);
  });

  it('should fail on invalid UUID', () => {
    const invalidRecord = {
      id: 'invalid_uuid',
      assetHash: 'test_hash'
    };
    const result = TrustRecordSchema.safeParse(invalidRecord);
    expect(result.success).toBe(false);
  });
});



