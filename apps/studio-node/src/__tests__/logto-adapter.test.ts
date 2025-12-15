/**
 * Integration tests for Logto Adapter
 */

import { describe, it, expect } from 'vitest';
import { LogtoAdapter, type LogtoWebhook, type StudioBootstrapPayload } from '../adapters/logto-adapter.js';

describe('LogtoAdapter', () => {
  const adapter = new LogtoAdapter();

  describe('validate', () => {
    it('should validate Logto webhook with user object', () => {
      const payload: LogtoWebhook = {
        event: 'PostRegister',
        user: {
          id: 'user-123',
          primaryEmail: 'test@example.com',
          name: 'Test User',
        },
      };

      expect(adapter.validate(payload)).toBe(true);
    });

    it('should validate Logto webhook with data object', () => {
      const payload: LogtoWebhook = {
        event: 'PostRegister',
        data: {
          id: 'user-123',
          primaryEmail: 'test@example.com',
          name: 'Test User',
        },
      };

      expect(adapter.validate(payload)).toBe(true);
    });

    it('should reject invalid payload', () => {
      const payload = {
        event: 'PostRegister',
        // Missing user/data
      };

      expect(adapter.validate(payload)).toBe(false);
    });
  });

  describe('transform', () => {
    it('should transform Logto webhook with user object to Studio format', async () => {
      const payload: LogtoWebhook = {
        event: 'PostRegister',
        user: {
          id: 'user-123',
          primaryEmail: 'test@example.com',
          name: 'Test User',
        },
      };

      const result = await adapter.transform(payload);

      expect(result).toEqual({
        id: 'user-123',
        primaryEmail: 'test@example.com',
        name: 'Test User',
      });
    });

    it('should transform Logto webhook with data object to Studio format', async () => {
      const payload: LogtoWebhook = {
        event: 'PostRegister',
        data: {
          id: 'user-456',
          primaryEmail: 'admin@example.com',
          name: 'Admin User',
        },
      };

      const result = await adapter.transform(payload);

      expect(result).toEqual({
        id: 'user-456',
        primaryEmail: 'admin@example.com',
        name: 'Admin User',
      });
    });

    it('should use email as name fallback when name is missing', async () => {
      const payload: LogtoWebhook = {
        event: 'PostRegister',
        user: {
          id: 'user-789',
          primaryEmail: 'noreply@example.com',
        },
      };

      const result = await adapter.transform(payload);

      expect(result).toEqual({
        id: 'user-789',
        primaryEmail: 'noreply@example.com',
        name: 'noreply@example.com',
      });
    });

    it('should throw error for invalid payload', async () => {
      const payload = {
        event: 'PostRegister',
        // Missing required fields
      };

      await expect(adapter.transform(payload)).rejects.toThrow();
    });

    it('should throw error when user data is missing', async () => {
      const payload: LogtoWebhook = {
        event: 'PostRegister',
        userId: 'user-123',
        // Missing primaryEmail
      };

      await expect(adapter.transform(payload)).rejects.toThrow('missing required fields');
    });
  });
});

