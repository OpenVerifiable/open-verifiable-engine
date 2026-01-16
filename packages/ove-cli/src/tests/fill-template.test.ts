/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Template Fill Engine Tests
 * 
 * Tests for automated documentation generation from config and code
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { fillTemplate, loadConfig, extractPlaceholders } from '../conformance/fill-template.js';
import { writeFile, readFile, rm, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

describe('Template Fill Engine', () => {
  const testDir = join(tmpdir(), 'ove-template-test');
  const configPath = join(testDir, 'test-config.json');
  const templatePath = join(testDir, 'test-template.md');
  
  const testConfig = {
    product: {
      name: 'Test Product',
      organization: 'Test Company',
      distinguishedName: {
        cn: 'Test Product C2PA',
        o: 'Test Company Inc',
        c: 'US'
      }
    },
    implementation: {
      class: 'backend',
      targetLevel: 1
    },
    security: {
      keyStorage: {
        method: 'vault-kv'
      }
    }
  };

  beforeEach(async () => {
    await mkdir(testDir, { recursive: true });
    await writeFile(configPath, JSON.stringify(testConfig, null, 2));
  });

  afterEach(async () => {
    await rm(testDir, { recursive: true, force: true });
  });

  describe('fillTemplate', () => {
    it('should replace all placeholders', async () => {
      const template = `# {{PRODUCT_NAME}}
Organization: {{ORGANIZATION}}
CN: {{CN}}
Level: {{TARGET_LEVEL}}`;
      
      await writeFile(templatePath, template);
      
      const result = await fillTemplate(templatePath, testConfig);
      
      expect(result).toContain('# Test Product');
      expect(result).toContain('Organization: Test Company');
      expect(result).toContain('CN: Test Product C2PA');
      expect(result).toContain('Level: 1');
      expect(result).not.toContain('{{');
    });

    it('should preserve manual sections', async () => {
      const template = `# {{PRODUCT_NAME}}

<!-- MANUAL: Add your description here -->

Implementation: {{IMPLEMENTATION_CLASS}}`;
      
      await writeFile(templatePath, template);
      
      const result = await fillTemplate(templatePath, testConfig);
      
      expect(result).toContain('<!-- MANUAL: Add your description here -->');
      expect(result).toContain('Implementation: backend');
    });

    it('should handle missing optional values', async () => {
      const template = `CN: {{CN}}
OU: {{OU}}`;
      
      await writeFile(templatePath, template);
      
      const result = await fillTemplate(templatePath, testConfig);
      
      expect(result).toContain('CN: Test Product C2PA');
      expect(result).toContain('OU: {{OU}}'); // Should remain if not in config
    });

    it('should handle nested config values', async () => {
      const template = `Key Storage: {{SECURITY_KEY_STORAGE_METHOD}}`;
      
      await writeFile(templatePath, template);
      
      const result = await fillTemplate(templatePath, testConfig);
      
      expect(result).toContain('Key Storage: vault-kv');
    });

    it('should escape special characters in replacements', async () => {
      const configWithSpecial = {
        ...testConfig,
        product: {
          ...testConfig.product,
          name: 'Test & Company (Inc.)'
        }
      };
      
      const template = `# {{PRODUCT_NAME}}`;
      await writeFile(templatePath, template);
      
      const result = await fillTemplate(templatePath, configWithSpecial);
      
      expect(result).toContain('Test & Company (Inc.)');
    });

    it('should handle multiple occurrences of same placeholder', async () => {
      const template = `# {{PRODUCT_NAME}}

Product: {{PRODUCT_NAME}}
Again: {{PRODUCT_NAME}}`;
      
      await writeFile(templatePath, template);
      
      const result = await fillTemplate(templatePath, testConfig);
      
      const occurrences = (result.match(/Test Product/g) || []).length;
      expect(occurrences).toBe(3);
    });
  });

  describe('loadConfig', () => {
    it('should load and parse JSON config', async () => {
      const config = await loadConfig(configPath);
      
      expect(config.product.name).toBe('Test Product');
      expect(config.implementation.class).toBe('backend');
    });

    it('should throw if config file not found', async () => {
      await expect(async () => {
        await loadConfig('/nonexistent/config.json');
      }).rejects.toThrow();
    });

    it('should throw if config is invalid JSON', async () => {
      await writeFile(configPath, 'not-valid-json');
      
      await expect(async () => {
        await loadConfig(configPath);
      }).rejects.toThrow();
    });
  });

  describe('extractPlaceholders', () => {
    it('should find all placeholders in template', () => {
      const template = `{{NAME}} and {{ORGANIZATION}} and {{NAME}} again`;
      
      const placeholders = extractPlaceholders(template);
      
      expect(placeholders).toContain('NAME');
      expect(placeholders).toContain('ORGANIZATION');
      expect(placeholders.length).toBe(2); // Unique only
    });

    it('should ignore manual sections', () => {
      const template = `{{NAME}}
<!-- MANUAL: {{NOT_A_PLACEHOLDER}} -->
{{REAL_PLACEHOLDER}}`;
      
      const placeholders = extractPlaceholders(template);
      
      expect(placeholders).toContain('NAME');
      expect(placeholders).toContain('REAL_PLACEHOLDER');
      expect(placeholders).not.toContain('NOT_A_PLACEHOLDER');
    });

    it('should handle empty template', () => {
      const placeholders = extractPlaceholders('No placeholders here');
      
      expect(placeholders).toEqual([]);
    });
  });
});

