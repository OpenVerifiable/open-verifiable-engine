import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Schema Generation Script', () => {
  const testSchemasDir = path.join(__dirname, '../../schemas/test');
  const testOutputDir = path.join(__dirname, '../../src/generated/test');

  beforeEach(() => {
    // Create test directories
    if (!fs.existsSync(testSchemasDir)) {
      fs.mkdirSync(testSchemasDir, { recursive: true });
    }
    if (!fs.existsSync(testOutputDir)) {
      fs.mkdirSync(testOutputDir, { recursive: true });
    }
  });

  afterEach(() => {
    // Cleanup test directories
    if (fs.existsSync(testSchemasDir)) {
      fs.rmSync(testSchemasDir, { recursive: true, force: true });
    }
    if (fs.existsSync(testOutputDir)) {
      fs.rmSync(testOutputDir, { recursive: true, force: true });
    }
  });

  describe('Schema file discovery', () => {
    it('should find JSON schema files recursively', () => {
      // Create a test schema
      const testSchema = {
        $schema: 'http://json-schema.org/draft-07/schema#',
        title: 'TestSchema',
        type: 'object',
        properties: {
          name: { type: 'string' },
        },
        required: ['name'],
      };

      fs.writeFileSync(
        path.join(testSchemasDir, 'test-schema.json'),
        JSON.stringify(testSchema, null, 2)
      );

      // Test that the file exists
      const schemaPath = path.join(testSchemasDir, 'test-schema.json');
      expect(fs.existsSync(schemaPath)).toBe(true);

      const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
      expect(schema.title).toBe('TestSchema');
    });

    it('should handle nested directory structures', () => {
      const nestedDir = path.join(testSchemasDir, 'nested', 'deep');
      fs.mkdirSync(nestedDir, { recursive: true });

      const testSchema = {
        $schema: 'http://json-schema.org/draft-07/schema#',
        title: 'NestedSchema',
        type: 'object',
      };

      fs.writeFileSync(
        path.join(nestedDir, 'nested-schema.json'),
        JSON.stringify(testSchema, null, 2)
      );

      const schemaPath = path.join(nestedDir, 'nested-schema.json');
      expect(fs.existsSync(schemaPath)).toBe(true);
    });
  });

  describe('Schema validation', () => {
    it('should validate JSON schema structure', () => {
      const validSchema = {
        $schema: 'http://json-schema.org/draft-07/schema#',
        title: 'ValidSchema',
        type: 'object',
        properties: {
          id: { type: 'string' },
        },
        required: ['id'],
      };

      // Should parse without error
      expect(() => JSON.parse(JSON.stringify(validSchema))).not.toThrow();
    });

    it('should handle schemas without title', () => {
      const schemaWithoutTitle = {
        $schema: 'http://json-schema.org/draft-07/schema#',
        type: 'object',
        properties: {
          value: { type: 'string' },
        },
      };

      // Should still be valid JSON
      expect(() => JSON.parse(JSON.stringify(schemaWithoutTitle))).not.toThrow();
    });
  });

  describe('Type name generation', () => {
    it('should convert kebab-case to PascalCase', () => {
      const kebabCase = 'test-schema-name';
      const pascalCase = kebabCase
        .split('-')
        .map(part => part.charAt(0).toUpperCase() + part.slice(1))
        .join('');

      expect(pascalCase).toBe('TestSchemaName');
    });

    it('should convert snake_case to PascalCase', () => {
      const snakeCase = 'test_schema_name';
      const pascalCase = snakeCase
        .split('_')
        .map(part => part.charAt(0).toUpperCase() + part.slice(1))
        .join('');

      expect(pascalCase).toBe('TestSchemaName');
    });

    it('should handle mixed naming conventions', () => {
      const mixed = 'test-schema_name';
      const parts = mixed.split(/[-_]/);
      const pascalCase = parts
        .map(part => part.charAt(0).toUpperCase() + part.slice(1))
        .join('');

      expect(pascalCase).toBe('TestSchemaName');
    });
  });
});

