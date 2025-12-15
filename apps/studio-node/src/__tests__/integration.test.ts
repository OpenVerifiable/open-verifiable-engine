/**
 * Integration tests for Studio Node
 * Tests the full webhook transformation and forwarding flow
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { LogtoAdapter } from '../adapters/logto-adapter.js';

describe('Studio Node Integration', () => {
  describe('Logto Webhook Transformation', () => {
    it('should transform PostRegister webhook correctly', async () => {
      const adapter = new LogtoAdapter();

      // Simulate Logto PostRegister webhook payload
      const logtoPayload = {
        event: 'PostRegister',
        user: {
          id: 'logto-user-123',
          primaryEmail: 'admin@originvault.io',
          name: 'System Admin',
        },
      };

      // Transform
      const transformed = await adapter.transform(logtoPayload);

      // Verify Studio format
      expect(transformed).toMatchObject({
        id: 'logto-user-123',
        primaryEmail: 'admin@originvault.io',
        name: 'System Admin',
      });
    });

    it('should handle webhook with data object', async () => {
      const adapter = new LogtoAdapter();

      // Simulate already-transformed payload (idempotent)
      const payload = {
        event: 'PostRegister',
        data: {
          id: 'user-456',
          primaryEmail: 'test@example.com',
          name: 'Test User',
        },
      };

      const transformed = await adapter.transform(payload);

      expect(transformed).toMatchObject({
        id: 'user-456',
        primaryEmail: 'test@example.com',
        name: 'Test User',
      });
    });
  });

  describe('Payload Validation', () => {
    it('should validate correct Logto payload', () => {
      const adapter = new LogtoAdapter();

      const payload = {
        event: 'PostRegister',
        user: {
          id: 'user-123',
          primaryEmail: 'test@example.com',
        },
      };

      expect(adapter.validate(payload)).toBe(true);
    });

    it('should reject invalid payload', () => {
      const adapter = new LogtoAdapter();

      const payload = {
        event: 'PostRegister',
        // Missing user/data
      };

      expect(adapter.validate(payload)).toBe(false);
    });
  });
});

