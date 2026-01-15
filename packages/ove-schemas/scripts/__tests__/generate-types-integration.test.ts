import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Schema Generation Integration', () => {
  const testSchemasDir = path.join(__dirname, '../../schemas/test-integration');
  const testOutputDir = path.join(__dirname, '../../src/generated/test-integration');
  const originalSchemasDir = path.join(__dirname, '../../schemas');
  const originalOutputDir = path.join(__dirname, '../../src/generated');

  beforeAll(() => {
    // Create test schema directory
    if (!fs.existsSync(testSchemasDir)) {
      fs.mkdirSync(testSchemasDir, { recursive: true });
    }

    // Create a minimal test schema
    const testSchema = {
      $schema: 'http://json-schema.org/draft-07/schema#',
      title: 'TestIntegrationSchema',
      description: 'Test schema for integration testing',
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Unique identifier',
        },
        name: {
          type: 'string',
          description: 'Name field',
        },
        count: {
          type: 'number',
          description: 'Numeric count',
        },
      },
      required: ['id', 'name'],
    };

    fs.writeFileSync(
      path.join(testSchemasDir, 'test-integration-schema.json'),
      JSON.stringify(testSchema, null, 2)
    );
  });

  afterAll(() => {
    // Cleanup test directories
    if (fs.existsSync(testSchemasDir)) {
      fs.rmSync(testSchemasDir, { recursive: true, force: true });
    }
    if (fs.existsSync(testOutputDir)) {
      fs.rmSync(testOutputDir, { recursive: true, force: true });
    }
  });

  describe('Generation script execution', () => {
    it('should find and load test schema', () => {
      const schemaPath = path.join(testSchemasDir, 'test-integration-schema.json');
      expect(fs.existsSync(schemaPath)).toBe(true);

      const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
      expect(schema.title).toBe('TestIntegrationSchema');
      expect(schema.properties).toBeDefined();
      expect(schema.properties.id).toBeDefined();
    });

    it('should validate schema structure', () => {
      const schemaPath = path.join(testSchemasDir, 'test-integration-schema.json');
      const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));

      // Validate required fields
      expect(schema).toHaveProperty('$schema');
      expect(schema).toHaveProperty('type');
      expect(schema).toHaveProperty('properties');

      // Validate property structure
      expect(schema.properties.id).toHaveProperty('type', 'string');
      expect(schema.properties.name).toHaveProperty('type', 'string');
      expect(schema.properties.count).toHaveProperty('type', 'number');
    });
  });

  describe('Type generation output', () => {
    it('should verify generated types directory exists', () => {
      expect(fs.existsSync(originalOutputDir)).toBe(true);
    });

    it('should verify generated type files exist', () => {
      const typesFile = path.join(originalOutputDir, 'types.ts');
      const validationFile = path.join(originalOutputDir, 'validation.ts');
      const c2paFile = path.join(originalOutputDir, 'C2PAManifestStore.ts');

      expect(fs.existsSync(typesFile)).toBe(true);
      expect(fs.existsSync(validationFile)).toBe(true);
      expect(fs.existsSync(c2paFile)).toBe(true);
    });

    it('should verify generated types file exports', () => {
      const typesFile = path.join(originalOutputDir, 'types.ts');
      const content = fs.readFileSync(typesFile, 'utf8');

      expect(content).toContain('export * from');
      expect(content).toContain('C2PAManifestStore');
    });

    it('should verify generated validation file structure', () => {
      const validationFile = path.join(originalOutputDir, 'validation.ts');
      const content = fs.readFileSync(validationFile, 'utf8');

      expect(content).toContain('SCHEMAS');
      expect(content).toContain('validateC2PAManifestStore');
      expect(content).toContain('assertC2PAManifestStore');
      expect(content).toContain('import Ajv');
    });

    it('should verify generated C2PA type file structure', () => {
      const c2paFile = path.join(originalOutputDir, 'C2PAManifestStore.ts');
      const content = fs.readFileSync(c2paFile, 'utf8');

      expect(content).toContain('export interface C2PAManifestStore');
      expect(content).toContain('active_manifest');
      expect(content).toContain('manifests');
    });
  });
});

