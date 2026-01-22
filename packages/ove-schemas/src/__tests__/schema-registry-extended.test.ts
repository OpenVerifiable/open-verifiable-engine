import { describe, it, expect, beforeEach } from 'vitest';
import { SchemaRegistry, type CredentialSchema } from '../schema-registry.js';
import type { VerifiableCredential } from '@veramo/core';

// Extended tests for better branch coverage - all using real implementations
describe('SchemaRegistry Extended Coverage', () => {
  let registry: SchemaRegistry;

  beforeEach(() => {
    registry = new SchemaRegistry();
  });

  describe('listSchemas', () => {
    it('should return empty array when no schemas loaded', async () => {
      const schemas = await registry.listSchemas();
      expect(schemas).toEqual([]);
    });

    it('should return all loaded schemas', async () => {
      // Add a test schema using real Map operations
      const testSchema: CredentialSchema = {
        id: 'test-schema-1',
        title: 'Test Schema 1',
        category: 'content',
        version: '1.0.0',
        content: { type: 'object' },
        trustFrameworks: ['ov-default'],
      };

      const registryInternal = registry as unknown as { schemas: Map<string, CredentialSchema> };
      registryInternal.schemas.set('test-schema-1', testSchema);

      const schemas = await registry.listSchemas();
      expect(schemas.length).toBe(1);
      expect(schemas[0].id).toBe('test-schema-1');
    });
  });

  describe('validateCredential edge cases', () => {
    it('should handle credential with nested objects', async () => {
      const testSchema = {
        $id: 'nested-schema',
        type: 'object',
        properties: {
          nested: {
            type: 'object',
            properties: {
              value: { type: 'string' },
            },
          },
        },
      };

      const registryInternal = registry as unknown as { 
        ajv: { addSchema: (schema: unknown, id: string) => void };
        schemas: Map<string, CredentialSchema>;
      };
      registryInternal.ajv.addSchema(testSchema, 'nested-schema');
      registryInternal.schemas.set('nested-schema', {
        id: 'nested-schema',
        title: 'Nested Schema',
        category: 'content',
        version: '1.0.0',
        content: testSchema,
        trustFrameworks: ['ov-default'],
      });

      const credential: VerifiableCredential = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential'],
        issuer: { id: 'did:web:example.com' },
        credentialSubject: {
          id: 'did:example:user',
          nested: { value: 'test' },
        },
        issuanceDate: '2024-01-01T00:00:00Z',
        proof: { type: 'Ed25519Signature2018', created: '2024-01-01T00:00:00Z', verificationMethod: 'did:example:user#key-1', proofPurpose: 'assertionMethod', jws: 'abc' }
      } as unknown as VerifiableCredential;

      const result = await registry.validateCredential(credential, 'nested-schema');
      expect(result.valid).toBe(true);
    });

    it('should handle credential with array properties', async () => {
      const testSchema = {
        $id: 'array-schema',
        type: 'object',
        properties: {
          items: {
            type: 'array',
            items: { type: 'string' },
          },
        },
      };

      const registryInternal = registry as unknown as { 
        ajv: { addSchema: (schema: unknown, id: string) => void };
        schemas: Map<string, CredentialSchema>;
      };
      registryInternal.ajv.addSchema(testSchema, 'array-schema');
      registryInternal.schemas.set('array-schema', {
        id: 'array-schema',
        title: 'Array Schema',
        category: 'content',
        version: '1.0.0',
        content: testSchema,
        trustFrameworks: ['ov-default'],
      });

      const credential: VerifiableCredential = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential'],
        issuer: { id: 'did:web:example.com' },
        credentialSubject: {
          id: 'did:example:user',
          items: ['item1', 'item2'],
        },
        issuanceDate: '2024-01-01T00:00:00Z',
        proof: { type: 'Ed25519Signature2018', created: '2024-01-01T00:00:00Z', verificationMethod: 'did:example:user#key-1', proofPurpose: 'assertionMethod', jws: 'abc' }
      } as unknown as VerifiableCredential;

      const result = await registry.validateCredential(credential, 'array-schema');
      expect(result.valid).toBe(true);
    });

    it('should handle validation errors with detailed messages', async () => {
      const testSchema = {
        $id: 'strict-schema',
        type: 'object',
        properties: {
          requiredField: { type: 'string' },
          numberField: { type: 'number' },
        },
        required: ['requiredField', 'numberField'],
      };

      const registryInternal = registry as unknown as { 
        ajv: { addSchema: (schema: unknown, id: string) => void };
        schemas: Map<string, CredentialSchema>;
      };
      registryInternal.ajv.addSchema(testSchema, 'strict-schema');
      registryInternal.schemas.set('strict-schema', {
        id: 'strict-schema',
        title: 'Strict Schema',
        category: 'content',
        version: '1.0.0',
        content: testSchema,
        trustFrameworks: ['ov-default'],
      });

      const credential: VerifiableCredential = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential'],
        issuer: { id: 'did:web:example.com' },
        credentialSubject: {
          id: 'did:example:user',
          requiredField: 'test',
          numberField: 'not-a-number', // Wrong type
        },
        issuanceDate: '2024-01-01T00:00:00Z',
        proof: { type: 'Ed25519Signature2018', created: '2024-01-01T00:00:00Z', verificationMethod: 'did:example:user#key-1', proofPurpose: 'assertionMethod', jws: 'abc' }
      } as unknown as VerifiableCredential;

      const result = await registry.validateCredential(credential, 'strict-schema');
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      // Real Ajv should provide detailed error about type mismatch
      expect(result.errors.some(e => e.includes('number') || e.includes('type'))).toBe(true);
    });
  });

  describe('getSchema edge cases', () => {
    it('should handle empty string schema ID', async () => {
      const result = await registry.getSchema('');
      expect(result).toBeNull();
    });

    it('should handle schema ID with special characters', async () => {
      const testSchema: CredentialSchema = {
        id: 'schema-with-special-chars-123',
        title: 'Special Schema',
        category: 'content',
        version: '1.0.0',
        content: { type: 'object' },
        trustFrameworks: ['ov-default'],
      };

      const registryInternal = registry as unknown as { schemas: Map<string, CredentialSchema> };
      registryInternal.schemas.set('schema-with-special-chars-123', testSchema);

      const result = await registry.getSchema('schema-with-special-chars-123');
      expect(result).toEqual(testSchema);
    });
  });

  describe('getSchemasForFramework', () => {
    it('should return empty array when no schemas match framework', async () => {
      const result = await registry.getSchemasForFramework('nonexistent-framework');
      expect(result).toEqual([]);
    });

    it('should return schemas matching a specific framework', async () => {
      const schema1: CredentialSchema = {
        id: 'schema-1',
        title: 'Schema 1',
        category: 'content',
        version: '1.0.0',
        content: { type: 'object' },
        trustFrameworks: ['ov-default', 'cawg'],
      };

      const schema2: CredentialSchema = {
        id: 'schema-2',
        title: 'Schema 2',
        category: 'identity',
        version: '1.0.0',
        content: { type: 'object' },
        trustFrameworks: ['cawg'],
      };

      const schema3: CredentialSchema = {
        id: 'schema-3',
        title: 'Schema 3',
        category: 'rights',
        version: '1.0.0',
        content: { type: 'object' },
        trustFrameworks: ['ov-default'],
      };

      const registryInternal = registry as unknown as { schemas: Map<string, CredentialSchema> };
      registryInternal.schemas.set('schema-1', schema1);
      registryInternal.schemas.set('schema-2', schema2);
      registryInternal.schemas.set('schema-3', schema3);

      const cawgSchemas = await registry.getSchemasForFramework('cawg');
      expect(cawgSchemas.length).toBe(2);
      expect(cawgSchemas.map(s => s.id)).toContain('schema-1');
      expect(cawgSchemas.map(s => s.id)).toContain('schema-2');
      expect(cawgSchemas.map(s => s.id)).not.toContain('schema-3');

      const ovSchemas = await registry.getSchemasForFramework('ov-default');
      expect(ovSchemas.length).toBe(2);
      expect(ovSchemas.map(s => s.id)).toContain('schema-1');
      expect(ovSchemas.map(s => s.id)).toContain('schema-3');
    });
  });

  describe('validateCredential schema detection', () => {
    it('should detect schema from credential type (exact match)', async () => {
      const testSchema = {
        $id: 'PoUCredential',
        type: 'object',
        properties: {
          assetSha256: { type: 'string' },
        },
      };

      const registryInternal = registry as unknown as { 
        ajv: { addSchema: (schema: unknown, id: string) => void };
        schemas: Map<string, CredentialSchema>;
      };
      registryInternal.ajv.addSchema(testSchema, 'PoUCredential');
      registryInternal.schemas.set('PoUCredential', {
        id: 'PoUCredential',
        title: 'PoU Credential',
        category: 'content',
        version: '1.0.0',
        content: testSchema,
        trustFrameworks: ['ov-default'],
      });

      const credential: VerifiableCredential = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential', 'PoUCredential'],
        issuer: { id: 'did:web:example.com' },
        credentialSubject: {
          id: 'did:example:user',
          assetSha256: 'abc123',
        },
        issuanceDate: '2024-01-01T00:00:00Z',
        proof: { type: 'Ed25519Signature2018', created: '2024-01-01T00:00:00Z', verificationMethod: 'did:example:user#key-1', proofPurpose: 'assertionMethod', jws: 'abc' }
      } as unknown as VerifiableCredential;

      // Validate without providing schemaId - should auto-detect
      const result = await registry.validateCredential(credential);
      expect(result.valid).toBe(true);
    });

    it('should detect schema from credential type (partial match)', async () => {
      const testSchema = {
        $id: 'proof-of-upload',
        type: 'object',
        properties: {
          assetSha256: { type: 'string' },
        },
      };

      const registryInternal = registry as unknown as { 
        ajv: { addSchema: (schema: unknown, id: string) => void };
        schemas: Map<string, CredentialSchema>;
      };
      registryInternal.ajv.addSchema(testSchema, 'proof-of-upload');
      registryInternal.schemas.set('proof-of-upload', {
        id: 'proof-of-upload',
        title: 'Proof of Upload',
        category: 'content',
        version: '1.0.0',
        content: testSchema,
        trustFrameworks: ['ov-default'],
      });

      // Use a type that will actually match via partial match logic
      // The detectSchema method checks if type.toLowerCase().includes(s.id.toLowerCase()) or vice versa
      // 'proof-of-upload' includes 'upload', so a type containing 'upload' should match
      // But we need the type to include the full 'proof-of-upload' or vice versa
      // Let's use 'proof' which is included in 'proof-of-upload'
      const credential: VerifiableCredential = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential', 'proof'], // 'proof-of-upload'.includes('proof') = true
        issuer: { id: 'did:web:example.com' },
        credentialSubject: {
          id: 'did:example:user',
          assetSha256: 'abc123',
        },
        issuanceDate: '2024-01-01T00:00:00Z',
        proof: { type: 'Ed25519Signature2018', created: '2024-01-01T00:00:00Z', verificationMethod: 'did:example:user#key-1', proofPurpose: 'assertionMethod', jws: 'abc' }
      } as unknown as VerifiableCredential;

      // Validate without providing schemaId - should auto-detect via partial match
      const result = await registry.validateCredential(credential);
      expect(result.valid).toBe(true);
    });

    it('should return error when schema cannot be detected', async () => {
      const credential: VerifiableCredential = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential', 'UnknownCredentialType'],
        issuer: { id: 'did:web:example.com' },
        credentialSubject: {
          id: 'did:example:user',
        },
        issuanceDate: '2024-01-01T00:00:00Z',
        proof: { type: 'Ed25519Signature2018', created: '2024-01-01T00:00:00Z', verificationMethod: 'did:example:user#key-1', proofPurpose: 'assertionMethod', jws: 'abc' }
      } as unknown as VerifiableCredential;

      // Validate without providing schemaId - should fail to detect
      const result = await registry.validateCredential(credential);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Schema not found');
    });

    it('should return error when schema validator not found', async () => {
      // Add schema to registry but not to Ajv
      const testSchema: CredentialSchema = {
        id: 'missing-validator',
        title: 'Missing Validator',
        category: 'content',
        version: '1.0.0',
        content: { type: 'object' },
        trustFrameworks: ['ov-default'],
      };

      const registryInternal = registry as unknown as { schemas: Map<string, CredentialSchema> };
      registryInternal.schemas.set('missing-validator', testSchema);

      const credential: VerifiableCredential = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential'],
        issuer: { id: 'did:web:example.com' },
        credentialSubject: {
          id: 'did:example:user',
        },
        issuanceDate: '2024-01-01T00:00:00Z',
        proof: { type: 'Ed25519Signature2018', created: '2024-01-01T00:00:00Z', verificationMethod: 'did:example:user#key-1', proofPurpose: 'assertionMethod', jws: 'abc' }
      } as unknown as VerifiableCredential;

      const result = await registry.validateCredential(credential, 'missing-validator');
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Schema validator not found');
    });
  });

});

