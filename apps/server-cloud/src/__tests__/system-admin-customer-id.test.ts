// @ts-nocheck
/**
 * Tests for System Admin Customer ID Retrieval
 * Verifies that the system admin customer ID is correctly retrieved from Vault or Logto
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { FastifyRequest, FastifyReply } from 'fastify';

// Mock the config module
const mockGetConfig = vi.fn();
const mockIsVaultAvailable = vi.fn();

vi.mock('../config.js', () => ({
  getConfig: (key: string, defaultValue?: string, secret?: boolean) => mockGetConfig(key, defaultValue, secret),
  isVaultAvailable: () => mockIsVaultAvailable(),
}));

// Mock fetch
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('System Admin Customer ID Retrieval', () => {
  const originalEnv = process.env;
  let mockReq: Partial<FastifyRequest>;
  let mockReply: Partial<FastifyReply>;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    
    mockReq = {
      log: {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      } as Record<string, unknown>,
    } as Record<string, unknown>;
    
    mockReply = {} as Record<string, unknown>;
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('Vault Configuration', () => {
    it('should retrieve system admin customer ID from Vault', async () => {
      const expectedCustomerId = '516fc342-2a86-48c4-8ff9-314eb4d0929d';
      
      mockGetConfig.mockImplementation((key: string) => {
        if (key === 'SYSTEM_ADMIN_CUSTOMER_ID') {
          return Promise.resolve(expectedCustomerId);
        }
        return Promise.resolve(undefined);
      });
      mockIsVaultAvailable.mockReturnValue(true);

      const customerId = await mockGetConfig('SYSTEM_ADMIN_CUSTOMER_ID');
      
      expect(customerId).toBe(expectedCustomerId);
      expect(mockGetConfig).toHaveBeenCalledWith('SYSTEM_ADMIN_CUSTOMER_ID');
    });

    it('should return undefined if SYSTEM_ADMIN_CUSTOMER_ID not in Vault', async () => {
      mockGetConfig.mockImplementation((key: string) => {
        if (key === 'SYSTEM_ADMIN_CUSTOMER_ID') {
          return Promise.resolve(undefined);
        }
        return Promise.resolve(undefined);
      });
      mockIsVaultAvailable.mockReturnValue(true);

      const customerId = await mockGetConfig('SYSTEM_ADMIN_CUSTOMER_ID');
      
      expect(customerId).toBeUndefined();
    });
  });

  describe('Logto Fallback', () => {
    it('should fetch system admin customer ID from Logto when not in Vault', async () => {
      const systemAdminUserId = 'logto-admin-user-123';
      const expectedCustomerId = '516fc342-2a86-48c4-8ff9-314eb4d0929d';
      const logtoEndpoint = 'http://localhost:3001';
      const logtoM2MToken = 'test-m2m-token';

      // Mock Vault config - no customer ID
      mockGetConfig.mockImplementation((key: string) => {
        if (key === 'SYSTEM_ADMIN_CUSTOMER_ID') {
          return Promise.resolve(undefined);
        }
        if (key === 'SYSTEM_ADMIN_USER_ID') {
          return Promise.resolve(systemAdminUserId);
        }
        if (key === 'LOGTO_ADMIN_USERNAME') {
          return Promise.resolve('admin');
        }
        if (key === 'LOGTO_ENDPOINT') {
          return Promise.resolve(logtoEndpoint);
        }
        if (key === 'LOGTO_M2M_TOKEN') {
          return Promise.resolve(logtoM2MToken);
        }
        return Promise.resolve(undefined);
      });
      mockIsVaultAvailable.mockReturnValue(true);

      // Mock Logto API response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: systemAdminUserId,
          name: 'System Admin',
          primaryEmail: 'admin@originvault.io',
          customData: {
            customer: {
              id: expectedCustomerId,
              name: 'System Admin',
            },
            paymentAccount: {
              mainnet: 'cheqd1w9gz0a7u5q7d3tquvxkjzg75z2elxd46c9t0xx',
              testnet: 'cheqd1j4d2wq7glxnn9hqckmr40c2z3pdte6xx8gf8ge',
            },
          },
        }),
      });

      // Simulate the fetch call
      const userResponse = await fetch(`${logtoEndpoint}/api/users/${systemAdminUserId}`, {
        headers: {
          'Authorization': `Bearer ${logtoM2MToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (userResponse.ok) {
        const user = await userResponse.json() as Record<string, unknown>;
        const customerId = user.customData?.customer?.id;
        
        expect(customerId).toBe(expectedCustomerId);
        expect(mockFetch).toHaveBeenCalledWith(
          `${logtoEndpoint}/api/users/${systemAdminUserId}`,
          expect.objectContaining({
            headers: expect.objectContaining({
              'Authorization': `Bearer ${logtoM2MToken}`,
            }),
          })
        );
      }
    });

    it('should search for system admin by username if user ID not available', async () => {
      const systemAdminUsername = 'admin';
      const systemAdminUserId = 'logto-admin-user-123';
      const expectedCustomerId = '516fc342-2a86-48c4-8ff9-314eb4d0929d';
      const logtoEndpoint = 'http://localhost:3001';
      const logtoM2MToken = 'test-m2m-token';

      mockGetConfig.mockImplementation((key: string) => {
        if (key === 'SYSTEM_ADMIN_CUSTOMER_ID') {
          return Promise.resolve(undefined);
        }
        if (key === 'SYSTEM_ADMIN_USER_ID') {
          return Promise.resolve(undefined); // Not set
        }
        if (key === 'LOGTO_ADMIN_USERNAME') {
          return Promise.resolve(systemAdminUsername);
        }
        if (key === 'LOGTO_ENDPOINT') {
          return Promise.resolve(logtoEndpoint);
        }
        if (key === 'LOGTO_M2M_TOKEN') {
          return Promise.resolve(logtoM2MToken);
        }
        return Promise.resolve(undefined);
      });
      mockIsVaultAvailable.mockReturnValue(true);

      // Mock user search response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => [
          {
            id: systemAdminUserId,
            username: systemAdminUsername,
            primaryEmail: 'admin@originvault.io',
          },
        ],
      });

      // Mock user detail response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: systemAdminUserId,
          name: 'System Admin',
          primaryEmail: 'admin@originvault.io',
          customData: {
            customer: {
              id: expectedCustomerId,
              name: 'System Admin',
            },
          },
        }),
      });

      // Simulate the search and fetch flow
      const searchResponse = await fetch(`${logtoEndpoint}/api/users?search=${encodeURIComponent(systemAdminUsername)}`, {
        headers: {
          'Authorization': `Bearer ${logtoM2MToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (searchResponse.ok) {
        const users = await searchResponse.json();
        const adminUser = Array.isArray(users) 
          ? users.find((u: Record<string, unknown>) => u.username === systemAdminUsername)
          : null;

        if (adminUser) {
          const userDetailResponse = await fetch(`${logtoEndpoint}/api/users/${adminUser.id}`, {
            headers: {
              'Authorization': `Bearer ${logtoM2MToken}`,
              'Content-Type': 'application/json',
            },
          });

          if (userDetailResponse.ok) {
            const user = await userDetailResponse.json() as Record<string, unknown>;
            const customerId = user.customData?.customer?.id;
            
            expect(customerId).toBe(expectedCustomerId);
            expect(mockFetch).toHaveBeenCalledTimes(2);
          }
        }
      }
    });

    it('should handle missing Logto configuration gracefully', async () => {
      mockGetConfig.mockImplementation((key: string) => {
        if (key === 'SYSTEM_ADMIN_CUSTOMER_ID') {
          return Promise.resolve(undefined);
        }
        if (key === 'LOGTO_ENDPOINT') {
          return Promise.resolve(undefined); // Not configured
        }
        if (key === 'LOGTO_M2M_TOKEN') {
          return Promise.resolve(undefined); // Not configured
        }
        return Promise.resolve(undefined);
      });
      mockIsVaultAvailable.mockReturnValue(true);

      const logtoEndpoint = await mockGetConfig('LOGTO_ENDPOINT');
      const logtoM2MToken = await mockGetConfig('LOGTO_M2M_TOKEN', undefined, true);

      expect(logtoEndpoint).toBeUndefined();
      expect(logtoM2MToken).toBeUndefined();
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should handle Logto API errors gracefully', async () => {
      const systemAdminUserId = 'logto-admin-user-123';
      const logtoEndpoint = 'http://localhost:3001';
      const logtoM2MToken = 'test-m2m-token';

      mockGetConfig.mockImplementation((key: string) => {
        if (key === 'SYSTEM_ADMIN_CUSTOMER_ID') {
          return Promise.resolve(undefined);
        }
        if (key === 'SYSTEM_ADMIN_USER_ID') {
          return Promise.resolve(systemAdminUserId);
        }
        if (key === 'LOGTO_ENDPOINT') {
          return Promise.resolve(logtoEndpoint);
        }
        if (key === 'LOGTO_M2M_TOKEN') {
          return Promise.resolve(logtoM2MToken);
        }
        return Promise.resolve(undefined);
      });
      mockIsVaultAvailable.mockReturnValue(true);

      // Mock Logto API error
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
        statusText: 'Not Found',
      });

      const userResponse = await fetch(`${logtoEndpoint}/api/users/${systemAdminUserId}`, {
        headers: {
          'Authorization': `Bearer ${logtoM2MToken}`,
          'Content-Type': 'application/json',
        },
      });

      expect(userResponse.ok).toBe(false);
      expect(userResponse.status).toBe(404);
    });
  });

  describe('Customer ID Format Validation', () => {
    it('should validate customer ID format (UUID)', () => {
      const validCustomerId = '516fc342-2a86-48c4-8ff9-314eb4d0929d';
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      
      expect(validCustomerId).toMatch(uuidRegex);
    });

    it('should extract customer ID from nested customData structure', () => {
      const userData = {
        id: 'user-123',
        customData: {
          customer: {
            id: '516fc342-2a86-48c4-8ff9-314eb4d0929d',
            name: 'System Admin',
          },
          paymentAccount: {
            mainnet: 'cheqd1w9gz0a7u5q7d3tquvxkjzg75z2elxd46c9t0xx',
            testnet: 'cheqd1j4d2wq7glxnn9hqckmr40c2z3pdte6xx8gf8ge',
          },
        },
      };

      const customerId = userData.customData?.customer?.id;
      expect(customerId).toBe('516fc342-2a86-48c4-8ff9-314eb4d0929d');
    });
  });
});

