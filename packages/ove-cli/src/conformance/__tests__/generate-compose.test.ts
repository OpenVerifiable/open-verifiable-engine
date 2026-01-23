/**
 * Tests for Docker Compose generation
 */

import { describe, it, expect } from 'vitest';
import {
  shouldIncludeCaddy,
  shouldIncludeVault,
  generateCaddyfile,
  generateDockerCompose,
  generateMinimalCompose,
} from '../generate-compose.js';
import type { ConformanceConfig } from '../fill-template.js';

describe('generate-compose', () => {
  const baseConfig: ConformanceConfig = {
    product: {
      name: 'Test Product',
      organization: 'Test Org',
      distinguishedName: {
        cn: 'Test Product',
        o: 'Test Org',
        c: 'US',
      },
    },
    implementation: {
      class: 'backend',
      targetLevel: 1,
    },
    security: {
      keyStorage: {
        method: 'file',
      },
    },
  };

  describe('shouldIncludeCaddy', () => {
    it('should return true when TLS provider is caddy', () => {
      const config: ConformanceConfig = {
        ...baseConfig,
        security: {
          ...baseConfig.security,
          hosting: {
            provider: 'aws',
            tls: {
              provider: 'caddy',
            },
          } as any,
        },
      };

      expect(shouldIncludeCaddy(config)).toBe(true);
    });

    it('should return false when TLS provider is not caddy', () => {
      const config: ConformanceConfig = {
        ...baseConfig,
        security: {
          ...baseConfig.security,
          hosting: {
            provider: 'aws',
            tls: {
              provider: 'nginx',
            },
          } as any,
        },
      };

      expect(shouldIncludeCaddy(config)).toBe(false);
    });

    it('should return false when hosting is not configured', () => {
      expect(shouldIncludeCaddy(baseConfig)).toBe(false);
    });

    it('should return false when TLS is not configured', () => {
      const config: ConformanceConfig = {
        ...baseConfig,
        security: {
          ...baseConfig.security,
          hosting: {
            provider: 'aws',
          },
        },
      };

      expect(shouldIncludeCaddy(config)).toBe(false);
    });
  });

  describe('shouldIncludeVault', () => {
    it('should return true for vault-kv method', () => {
      const config: ConformanceConfig = {
        ...baseConfig,
        security: {
          keyStorage: {
            method: 'vault-kv',
          },
        },
      };

      expect(shouldIncludeVault(config)).toBe(true);
    });

    it('should return true for vault-transit method', () => {
      const config: ConformanceConfig = {
        ...baseConfig,
        security: {
          keyStorage: {
            method: 'vault-transit',
          },
        },
      };

      expect(shouldIncludeVault(config)).toBe(true);
    });

    it('should return false for file method', () => {
      expect(shouldIncludeVault(baseConfig)).toBe(false);
    });

    it('should return false for other methods', () => {
      const config: ConformanceConfig = {
        ...baseConfig,
        security: {
          keyStorage: {
            method: 'aws-kms',
          },
        },
      };

      expect(shouldIncludeVault(config)).toBe(false);
    });
  });

  describe('generateCaddyfile', () => {
    it('should generate Caddyfile with default TLS version', () => {
      const config: ConformanceConfig = {
        ...baseConfig,
        security: {
          ...baseConfig.security,
          hosting: {
            provider: 'aws',
            tls: {
              provider: 'caddy',
            },
          } as any,
        },
      };

      const result = generateCaddyfile(config);

      expect(result).toContain('# Caddyfile for Test Product');
      expect(result).toContain('auto_https on');
      expect(result).toContain('c2pa.yourdomain.com');
      expect(result).toContain('reverse_proxy c2pa-server:3000');
      expect(result).toContain('protocols tls1.3');
    });

    it('should generate Caddyfile with custom TLS version', () => {
      const config: ConformanceConfig = {
        ...baseConfig,
        security: {
          ...baseConfig.security,
          hosting: {
            provider: 'aws',
            tls: {
              provider: 'caddy',
              version: '1.2',
            },
          } as any,
        },
      };

      const result = generateCaddyfile(config);

      expect(result).toContain('protocols tls1.2');
    });

    it('should include product name in comments', () => {
      const config: ConformanceConfig = {
        ...baseConfig,
        product: {
          ...baseConfig.product,
          name: 'My Custom Product',
        },
        security: {
          ...baseConfig.security,
          hosting: {
            provider: 'aws',
            tls: {
              provider: 'caddy',
            },
          } as any,
        },
      };

      const result = generateCaddyfile(config);

      expect(result).toContain('# Caddyfile for My Custom Product');
    });
  });

  describe('generateDockerCompose', () => {
    it('should generate minimal compose without Caddy or Vault', () => {
      const result = generateDockerCompose(baseConfig);

      expect(result).toContain('# Docker Compose for Test Product');
      expect(result).toContain('c2pa-server:');
      expect(result).toContain('ports:');
      expect(result).toContain('"3000:3000"');
      expect(result).not.toContain('caddy:');
      expect(result).not.toContain('vault:');
    });

    it('should include Caddy when configured', () => {
      const config: ConformanceConfig = {
        ...baseConfig,
        security: {
          ...baseConfig.security,
          hosting: {
            provider: 'aws',
            tls: {
              provider: 'caddy',
            },
          } as any,
        },
      };

      const result = generateDockerCompose(config);

      expect(result).toContain('caddy:');
      expect(result).toContain('image: caddy:latest');
      expect(result).toContain('"443:443"');
      expect(result).toContain('"80:80"');
      expect(result).toContain('caddy_data:');
      expect(result).toContain('caddy_config:');
      // Server should expose, not publish ports when Caddy is present
      expect(result).toContain('expose:');
      expect(result).toContain('"3000"');
    });

    it('should include Vault when configured', () => {
      const config: ConformanceConfig = {
        ...baseConfig,
        security: {
          keyStorage: {
            method: 'vault-kv',
          },
        },
      };

      const result = generateDockerCompose(config);

      expect(result).toContain('vault:');
      expect(result).toContain('image: hashicorp/vault:latest');
      expect(result).toContain('"8200:8200"');
      expect(result).toContain('VAULT_ADDR=http://vault:8200');
      expect(result).toContain('VAULT_TOKEN');
      expect(result).toContain('vault_data:');
      expect(result).toContain('depends_on:');
      expect(result).toContain('- vault');
    });

    it('should include both Caddy and Vault when configured', () => {
      const config: ConformanceConfig = {
        ...baseConfig,
        security: {
          keyStorage: {
            method: 'vault-kv',
          },
          hosting: {
            provider: 'aws',
            tls: {
              provider: 'caddy',
            },
          } as any,
        },
      };

      const result = generateDockerCompose(config);

      expect(result).toContain('caddy:');
      expect(result).toContain('vault:');
      expect(result).toContain('caddy_data:');
      expect(result).toContain('vault_data:');
    });

    it('should include product name and implementation details', () => {
      const config: ConformanceConfig = {
        ...baseConfig,
        product: {
          ...baseConfig.product,
          name: 'Custom Product',
        },
        implementation: {
          class: 'edge',
          targetLevel: 2,
        },
      };

      const result = generateDockerCompose(config);

      expect(result).toContain('# Docker Compose for Custom Product');
      expect(result).toContain('C2PA edge implementation, Level 2');
    });

    it('should include environment variables for C2PA', () => {
      const result = generateDockerCompose(baseConfig);

      expect(result).toContain('C2PA_CERT_PATH=/certs/certificate.pem');
      expect(result).toContain('C2PA_KEY_PATH=/certs/private_key.encrypted.json');
      expect(result).toContain('C2PA_KEY_PASSWORD');
      expect(result).toContain('C2PA_TSA_URL');
    });

    it('should include volumes for certificates', () => {
      const result = generateDockerCompose(baseConfig);

      expect(result).toContain('volumes:');
      expect(result).toContain('./certs:/certs:ro');
    });

    it('should set restart policy', () => {
      const result = generateDockerCompose(baseConfig);

      expect(result).toContain('restart: unless-stopped');
    });
  });

  describe('generateMinimalCompose', () => {
    it('should generate minimal compose without extras', () => {
      const result = generateMinimalCompose(baseConfig);

      expect(result).toContain('# Minimal Docker Compose for Test Product');
      expect(result).toContain('No Caddy, no Vault - just C2PA server');
      expect(result).toContain('c2pa-server:');
      expect(result).toContain('ports:');
      expect(result).toContain('"3000:3000"');
      expect(result).not.toContain('caddy:');
      expect(result).not.toContain('vault:');
    });

    it('should include product name', () => {
      const config: ConformanceConfig = {
        ...baseConfig,
        product: {
          ...baseConfig.product,
          name: 'Minimal Product',
        },
      };

      const result = generateMinimalCompose(config);

      expect(result).toContain('# Minimal Docker Compose for Minimal Product');
    });

    it('should include basic environment variables', () => {
      const result = generateMinimalCompose(baseConfig);

      expect(result).toContain('C2PA_CERT_PATH=/certs/certificate.pem');
      expect(result).toContain('C2PA_KEY_PATH=/certs/private_key.encrypted.json');
      expect(result).toContain('C2PA_KEY_PASSWORD');
    });

    it('should include certificate volumes', () => {
      const result = generateMinimalCompose(baseConfig);

      expect(result).toContain('volumes:');
      expect(result).toContain('./certs:/certs:ro');
    });
  });
});


