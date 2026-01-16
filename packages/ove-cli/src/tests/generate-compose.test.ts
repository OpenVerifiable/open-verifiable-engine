/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Docker Compose Generator Tests
 * 
 * Tests for automated docker-compose.yml generation from config
 */

import { describe, it, expect } from 'vitest';
import {
  generateDockerCompose,
  shouldIncludeCaddy,
  shouldIncludeVault,
  generateCaddyfile
} from '../conformance/generate-compose.js';
import type { ConformanceConfig } from '../conformance/fill-template.js';

describe('Docker Compose Generator', () => {
  const minimalConfig: ConformanceConfig = {
    product: {
      name: 'Test Product',
      organization: 'Test Org',
      distinguishedName: { cn: 'Test', o: 'Test Org', c: 'US' }
    },
    implementation: {
      class: 'backend',
      targetLevel: 1
    },
    security: {
      keyStorage: { method: 'file-encrypted' },
      hosting: { provider: 'docker', region: 'local' }
    }
  };

  describe('generateDockerCompose', () => {
    it('should generate minimal compose file', () => {
      const compose = generateDockerCompose(minimalConfig);
      
      expect(compose).toContain('version:');
      expect(compose).toContain('services:');
      expect(compose).toContain('c2pa-server:');
    });

    it('should include environment variables', () => {
      const compose = generateDockerCompose(minimalConfig);
      
      expect(compose).toContain('C2PA_CERT_PATH');
      expect(compose).toContain('C2PA_KEY_PATH');
      expect(compose).toContain('NODE_ENV');
    });

    it('should include volume mounts for certs', () => {
      const compose = generateDockerCompose(minimalConfig);
      
      expect(compose).toContain('./certs:/certs');
    });

    it('should include Caddy if TLS configured', () => {
      const configWithTLS = {
        ...minimalConfig,
        security: {
          ...minimalConfig.security,
          hosting: {
            ...minimalConfig.security.hosting,
            tls: { version: '1.3', provider: 'caddy' }
          }
        }
      };
      
      const compose = generateDockerCompose(configWithTLS as any);
      
      expect(compose).toContain('caddy:');
      expect(compose).toContain('caddy:latest');
    });

    it('should include Vault if vault-kv storage method', () => {
      const configWithVault = {
        ...minimalConfig,
        security: {
          ...minimalConfig.security,
          keyStorage: { method: 'vault-kv' }
        }
      };
      
      const compose = generateDockerCompose(configWithVault);
      
      expect(compose).toContain('vault:');
      expect(compose).toContain('hashicorp/vault');
    });

    it('should not include Vault if file-encrypted', () => {
      const compose = generateDockerCompose(minimalConfig);
      
      expect(compose).not.toContain('vault:');
    });
  });

  describe('shouldIncludeCaddy', () => {
    it('should return true if TLS provider is caddy', () => {
      const config = {
        ...minimalConfig,
        security: {
          ...minimalConfig.security,
          hosting: {
            ...minimalConfig.security.hosting,
            tls: { provider: 'caddy' }
          }
        }
      };
      
      expect(shouldIncludeCaddy(config as any)).toBe(true);
    });

    it('should return false if no TLS config', () => {
      expect(shouldIncludeCaddy(minimalConfig)).toBe(false);
    });

    it('should return false if TLS provider is not caddy', () => {
      const config = {
        ...minimalConfig,
        security: {
          ...minimalConfig.security,
          hosting: {
            ...minimalConfig.security.hosting,
            tls: { provider: 'nginx' }
          }
        }
      };
      
      expect(shouldIncludeCaddy(config as any)).toBe(false);
    });
  });

  describe('shouldIncludeVault', () => {
    it('should return true for vault-kv method', () => {
      const config = {
        ...minimalConfig,
        security: {
          ...minimalConfig.security,
          keyStorage: { method: 'vault-kv' }
        }
      };
      
      expect(shouldIncludeVault(config)).toBe(true);
    });

    it('should return true for vault-transit method', () => {
      const config = {
        ...minimalConfig,
        security: {
          ...minimalConfig.security,
          keyStorage: { method: 'vault-transit' }
        }
      };
      
      expect(shouldIncludeVault(config)).toBe(true);
    });

    it('should return false for file-encrypted', () => {
      expect(shouldIncludeVault(minimalConfig)).toBe(false);
    });
  });

  describe('generateCaddyfile', () => {
    it('should generate Caddyfile with TLS 1.3', () => {
      const config = {
        ...minimalConfig,
        security: {
          ...minimalConfig.security,
          hosting: {
            ...minimalConfig.security.hosting,
            tls: { version: '1.3', provider: 'caddy' }
          }
        }
      };
      
      const caddyfile = generateCaddyfile(config as any);
      
      expect(caddyfile).toContain('tls');
      expect(caddyfile).toContain('protocols tls1.3');
      expect(caddyfile).toContain('reverse_proxy');
    });

    it('should use product name in comments', () => {
      const caddyfile = generateCaddyfile(minimalConfig as any);
      
      expect(caddyfile).toContain('Test Product');
    });
  });
});

