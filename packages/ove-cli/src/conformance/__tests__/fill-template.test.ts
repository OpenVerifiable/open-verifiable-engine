/**
 * Tests for template filling functionality
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  loadConfig,
  extractPlaceholders,
  fillTemplate,
  fillTemplateToFile,
  type ConformanceConfig,
} from '../fill-template.js';
import { readFile, writeFile } from 'node:fs/promises';

// Mock fs/promises
vi.mock('node:fs/promises', () => ({
  readFile: vi.fn(),
  writeFile: vi.fn(),
}));

describe('fill-template', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('loadConfig', () => {
    it('should load and parse JSON config file', async () => {
      const configData: ConformanceConfig = {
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

      (readFile as any).mockResolvedValue(JSON.stringify(configData));

      const result = await loadConfig('test-config.json');

      expect(readFile).toHaveBeenCalledWith('test-config.json', 'utf8');
      expect(result).toEqual(configData);
    });

    it('should handle file read errors', async () => {
      (readFile as any).mockRejectedValue(new Error('File not found'));

      await expect(loadConfig('missing.json')).rejects.toThrow('File not found');
    });

    it('should handle invalid JSON', async () => {
      (readFile as any).mockResolvedValue('invalid json');

      await expect(loadConfig('invalid.json')).rejects.toThrow();
    });
  });

  describe('extractPlaceholders', () => {
    it('should extract unique placeholders from template', () => {
      const template = 'Product: {{PRODUCT_NAME}}, Org: {{ORGANIZATION}}, Version: {{VERSION}}';
      const result = extractPlaceholders(template);

      expect(result).toEqual(['PRODUCT_NAME', 'ORGANIZATION', 'VERSION']);
    });

    it('should extract unique placeholders (no duplicates)', () => {
      const template = '{{PRODUCT_NAME}} and {{PRODUCT_NAME}} again';
      const result = extractPlaceholders(template);

      expect(result).toEqual(['PRODUCT_NAME']);
    });

    it('should ignore placeholders in MANUAL comments', () => {
      const template = `
        Product: {{PRODUCT_NAME}}
        <!-- MANUAL: {{MANUAL_PLACEHOLDER}} -->
        Org: {{ORGANIZATION}}
      `;
      const result = extractPlaceholders(template);

      expect(result).toContain('PRODUCT_NAME');
      expect(result).toContain('ORGANIZATION');
      expect(result).not.toContain('MANUAL_PLACEHOLDER');
    });

    it('should handle empty template', () => {
      const result = extractPlaceholders('');
      expect(result).toEqual([]);
    });

    it('should handle template with no placeholders', () => {
      const template = 'This is a plain template with no placeholders';
      const result = extractPlaceholders(template);
      expect(result).toEqual([]);
    });

    it('should handle multiple MANUAL sections', () => {
      const template = `
        {{PRODUCT_NAME}}
        <!-- MANUAL: {{IGNORE_THIS}} -->
        {{ORGANIZATION}}
        <!-- MANUAL: {{IGNORE_THIS_TOO}} -->
        {{VERSION}}
      `;
      const result = extractPlaceholders(template);

      expect(result).toEqual(['PRODUCT_NAME', 'ORGANIZATION', 'VERSION']);
      expect(result).not.toContain('IGNORE_THIS');
      expect(result).not.toContain('IGNORE_THIS_TOO');
    });
  });

  describe('fillTemplate', () => {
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
          method: 'vault-kv',
        },
      },
    };

    it('should fill template with basic config values', async () => {
      const template = 'Product: {{PRODUCT_NAME}}, Org: {{ORGANIZATION}}, CN: {{CN}}';
      (readFile as any).mockResolvedValue(template);

      const result = await fillTemplate('template.md', baseConfig);

      expect(result).toBe('Product: Test Product, Org: Test Org, CN: Test Product');
    });

    it('should fill all product placeholders', async () => {
      const template = `
        Product: {{PRODUCT_NAME}}
        Organization: {{ORGANIZATION}}
        CN: {{CN}}
        O: {{O}}
        C: {{C}}
      `;
      (readFile as any).mockResolvedValue(template);

      const result = await fillTemplate('template.md', baseConfig);

      expect(result).toContain('Product: Test Product');
      expect(result).toContain('Organization: Test Org');
      expect(result).toContain('CN: Test Product');
      expect(result).toContain('O: Test Org');
      expect(result).toContain('C: US');
    });

    it('should handle optional OU field', async () => {
      const configWithOU: ConformanceConfig = {
        ...baseConfig,
        product: {
          ...baseConfig.product,
          distinguishedName: {
            ...baseConfig.product.distinguishedName,
            ou: 'Engineering',
          },
        },
      };

      const template = 'OU: {{OU}}';
      (readFile as any).mockResolvedValue(template);

      const result = await fillTemplate('template.md', configWithOU);

      expect(result).toBe('OU: Engineering');
    });

    it('should not include OU when not provided', async () => {
      const template = 'OU: {{OU}}';
      (readFile as any).mockResolvedValue(template);

      const result = await fillTemplate('template.md', baseConfig);

      expect(result).toBe('OU: {{OU}}'); // Placeholder remains
    });

    it('should fill implementation placeholders', async () => {
      const template = 'Class: {{IMPLEMENTATION_CLASS}}, Level: {{TARGET_LEVEL}}';
      (readFile as any).mockResolvedValue(template);

      const result = await fillTemplate('template.md', baseConfig);

      expect(result).toBe('Class: backend, Level: 1');
    });

    it('should fill security placeholders', async () => {
      const template = `
        Method: {{SECURITY_KEY_STORAGE_METHOD}}
        Encryption: {{SECURITY_KEY_STORAGE_ENCRYPTION}}
        Access: {{SECURITY_KEY_STORAGE_ACCESS_CONTROL}}
      `;
      (readFile as any).mockResolvedValue(template);

      const result = await fillTemplate('template.md', baseConfig);

      expect(result).toContain('Method: vault-kv');
      expect(result).toContain('Encryption: aes-256-gcm');
      expect(result).toContain('Access: process-isolation');
    });

    it('should use custom encryption and access control values', async () => {
      const configWithCustom: ConformanceConfig = {
        ...baseConfig,
        security: {
          keyStorage: {
            method: 'file',
            encryption: 'aes-128-gcm',
            accessControl: 'file-permissions',
          },
        },
      };

      const template = 'Encryption: {{SECURITY_KEY_STORAGE_ENCRYPTION}}, Access: {{SECURITY_KEY_STORAGE_ACCESS_CONTROL}}';
      (readFile as any).mockResolvedValue(template);

      const result = await fillTemplate('template.md', configWithCustom);

      expect(result).toBe('Encryption: aes-128-gcm, Access: file-permissions');
    });

    it('should fill optional certificate provider', async () => {
      const configWithCert: ConformanceConfig = {
        ...baseConfig,
        security: {
          ...baseConfig.security,
          certificates: {
            provider: 'ssl.com',
          },
        },
      };

      const template = 'Provider: {{SECURITY_CERTIFICATES_PROVIDER}}';
      (readFile as any).mockResolvedValue(template);

      const result = await fillTemplate('template.md', configWithCert);

      expect(result).toBe('Provider: ssl.com');
    });

    it('should fill optional hosting provider and region', async () => {
      const configWithHosting: ConformanceConfig = {
        ...baseConfig,
        security: {
          ...baseConfig.security,
          hosting: {
            provider: 'aws',
            region: 'us-east-1',
          },
        },
      };

      const template = 'Provider: {{SECURITY_HOSTING_PROVIDER}}, Region: {{SECURITY_HOSTING_REGION}}';
      (readFile as any).mockResolvedValue(template);

      const result = await fillTemplate('template.md', configWithHosting);

      expect(result).toBe('Provider: aws, Region: us-east-1');
    });

    it('should fill capabilities as comma-separated lists', async () => {
      const configWithCaps: ConformanceConfig = {
        ...baseConfig,
        implementation: {
          ...baseConfig.implementation,
          capabilities: {
            generator: ['jpeg', 'png', 'webp'],
            validator: ['jpeg', 'png'],
          },
        },
      };

      const template = 'Gen: {{CAPABILITIES_GENERATOR}}, Val: {{CAPABILITIES_VALIDATOR}}';
      (readFile as any).mockResolvedValue(template);

      const result = await fillTemplate('template.md', configWithCaps);

      expect(result).toBe('Gen: jpeg, png, webp, Val: jpeg, png');
    });

    it('should fill DATE placeholder with current date', async () => {
      const template = 'Date: {{DATE}}';
      (readFile as any).mockResolvedValue(template);

      const result = await fillTemplate('template.md', baseConfig);

      const today = new Date().toISOString().split('T')[0];
      expect(result).toBe(`Date: ${today}`);
    });

    it('should handle product description when provided', async () => {
      const configWithDesc: ConformanceConfig = {
        ...baseConfig,
        product: {
          ...baseConfig.product,
          description: 'A test product for C2PA conformance',
        },
      };

      const template = 'Description: {{PRODUCT_DESCRIPTION}}';
      (readFile as any).mockResolvedValue(template);

      const result = await fillTemplate('template.md', configWithDesc);

      expect(result).toBe('Description: A test product for C2PA conformance');
    });

    it('should handle version from config', async () => {
      const template = 'Version: {{VERSION}}';
      (readFile as any).mockResolvedValue(template);

      const configWithVersion = {
        ...baseConfig,
        product: {
          ...baseConfig.product,
          version: '2.0.0',
        },
      } as any;

      const result = await fillTemplate('template.md', configWithVersion);

      expect(result).toBe('Version: 2.0.0');
    });

    it('should default version to 1.0 when not provided', async () => {
      const template = 'Version: {{VERSION}}';
      (readFile as any).mockResolvedValue(template);

      const result = await fillTemplate('template.md', baseConfig);

      expect(result).toBe('Version: 1.0');
    });

    it('should replace multiple occurrences of same placeholder', async () => {
      const template = '{{PRODUCT_NAME}} and {{PRODUCT_NAME}} again';
      (readFile as any).mockResolvedValue(template);

      const result = await fillTemplate('template.md', baseConfig);

      expect(result).toBe('Test Product and Test Product again');
    });

    it('should preserve MANUAL sections', async () => {
      const template = `
        Product: {{PRODUCT_NAME}}
        <!-- MANUAL: This section should remain untouched -->
        Org: {{ORGANIZATION}}
      `;
      (readFile as any).mockResolvedValue(template);

      const result = await fillTemplate('template.md', baseConfig);

      expect(result).toContain('Product: Test Product');
      expect(result).toContain('<!-- MANUAL: This section should remain untouched -->');
      expect(result).toContain('Org: Test Org');
    });

    it('should handle file read errors', async () => {
      (readFile as any).mockRejectedValue(new Error('File not found'));

      await expect(fillTemplate('missing.md', baseConfig)).rejects.toThrow('File not found');
    });
  });

  describe('fillTemplateToFile', () => {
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

    it('should load config, fill template, and write to file', async () => {
      const template = 'Product: {{PRODUCT_NAME}}';
      const filled = 'Product: Test Product';

      (readFile as any)
        .mockResolvedValueOnce(JSON.stringify(baseConfig)) // config read
        .mockResolvedValueOnce(template); // template read

      await fillTemplateToFile('template.md', 'output.md', 'config.json');

      expect(readFile).toHaveBeenCalledWith('config.json', 'utf8');
      expect(readFile).toHaveBeenCalledWith('template.md', 'utf8');
      expect(writeFile).toHaveBeenCalledWith('output.md', filled, 'utf8');
    });

    it('should handle config load errors', async () => {
      (readFile as any).mockRejectedValueOnce(new Error('Config not found'));

      await expect(
        fillTemplateToFile('template.md', 'output.md', 'missing.json')
      ).rejects.toThrow('Config not found');
    });

    it('should handle template read errors', async () => {
      (readFile as any)
        .mockResolvedValueOnce(JSON.stringify(baseConfig))
        .mockRejectedValueOnce(new Error('Template not found'));

      await expect(
        fillTemplateToFile('missing.md', 'output.md', 'config.json')
      ).rejects.toThrow('Template not found');
    });

    it('should handle write errors', async () => {
      const template = 'Product: {{PRODUCT_NAME}}';

      (readFile as any)
        .mockResolvedValueOnce(JSON.stringify(baseConfig))
        .mockResolvedValueOnce(template);

      (writeFile as any).mockRejectedValue(new Error('Write failed'));

      await expect(
        fillTemplateToFile('template.md', 'output.md', 'config.json')
      ).rejects.toThrow('Write failed');
    });
  });
});


