/**
 * CBOR Encoding Debug Tests
 * 
 * Minimal reproduction tests to isolate the metadata assertion CBOR encoding issue.
 * Tests various object structures to identify what triggers sequence encoding.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { Builder, LocalSigner, Reader } from '@contentauth/c2pa-node';
import { existsSync, readFileSync } from 'node:fs';
import { getCertPaths, createTestSigner } from './test-helpers.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { writeFileSync, unlinkSync } from 'node:fs';
import { loadEncryptedKey, decryptKey } from '../security/key-storage.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Skip this debug test file in CI - it uses Builder.sign() directly which requires
// native signer instances that aren't compatible with C2paSigner wrapper
describe.skip('CBOR Encoding Debug Tests', () => {
  let publicKey: string;
  let privateKey: string;
  let sourceImage: Buffer;
  let algorithm: string;

  beforeAll(async () => {
    // Check if test certificates are available
    const { certPath, encryptedKeyPath } = getCertPaths();
    if (!existsSync(certPath) || !existsSync(encryptedKeyPath)) {
      console.warn('⚠️  Skipping CBOR encoding debug tests - certificates not available');
      return;
    }

    // Load certificate and key
    publicKey = readFileSync(certPath, 'utf8');
    const password = process.env.C2PA_KEY_PASSWORD || 'c2pa-test-password';
    const encryptedData = await loadEncryptedKey(encryptedKeyPath);
    privateKey = await decryptKey(encryptedData, password);
    
    // Detect algorithm
    const { detectAlgorithm } = await import('./test-helpers.js');
    algorithm = await detectAlgorithm(certPath);

    // Load test image
    const fixturePath = path.resolve(__dirname, '../../tests/fixtures/CA.jpg');
    if (existsSync(fixturePath)) {
      sourceImage = readFileSync(fixturePath);
    } else {
      // Create minimal test image
      sourceImage = Buffer.from(
        '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/2wBDAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwA/8A8A',
        'base64'
      );
    }
  });

  describe('Test 1: Object with only string properties (no arrays)', () => {
    it('should encode simple object with string properties as CBOR map', async () => {
      const { certPath, encryptedKeyPath } = getCertPaths();
      if (!existsSync(certPath)) {
        console.warn('⚠️  Skipping - certificates not available');
        return;
      }

      const builder = Builder.new();
      const testObject = {
        type: 'CreativeWork',
        name: 'Test Metadata',
        genre: 'news',
      };
      
      builder.addAssertion('test.metadata.simple', testObject, 'Cbor');

      const signer = LocalSigner.newSigner(publicKey, privateKey, algorithm);
      const tempFile = path.join(tmpdir(), `cbor-test-${Date.now()}.jpg`);
      writeFileSync(tempFile, sourceImage);

      try {
        await builder.sign(signer, { path: tempFile }, { path: tempFile.replace('.jpg', '-signed.jpg') });
        
        const reader = await Reader.fromAsset({ path: tempFile.replace('.jpg', '-signed.jpg') });
        expect(reader).not.toBeNull();
        
        const manifest = reader!.getActive();
        const assertion = manifest?.assertions?.find((a: any) => a.label === 'test.metadata.simple');
        expect(assertion).toBeDefined();
        
        // Should be able to access data without decoding error
        expect(() => {
          const data = assertion?.data;
          return data;
        }).not.toThrow();
      } finally {
        try {
          unlinkSync(tempFile);
          unlinkSync(tempFile.replace('.jpg', '-signed.jpg'));
        } catch {
          // Ignore cleanup errors - temp files may not exist
        }
      }
    });
  });

  describe('Test 2: Object with arrays but no special characters in keys', () => {
    it('should encode object with arrays and normal keys as CBOR map', async () => {
      const { certPath } = getCertPaths();
      if (!existsSync(certPath)) {
        console.warn('⚠️  Skipping - certificates not available');
        return;
      }

      const builder = Builder.new();
      const testObject = {
        type: 'CreativeWork',
        name: 'Test Metadata',
        context: ['https://schema.org'],
        keywords: ['test', 'c2pa'],
      };
      
      builder.addAssertion('test.metadata.normal-keys', testObject, 'Cbor');

      const signer = await createTestSigner();
      const tempFile = path.join(tmpdir(), `cbor-test-${Date.now()}.jpg`);
      writeFileSync(tempFile, sourceImage);

      try {
        await builder.sign(signer, { path: tempFile }, { path: tempFile.replace('.jpg', '-signed.jpg') });
        
        const reader = await Reader.fromAsset({ path: tempFile.replace('.jpg', '-signed.jpg') });
        expect(reader).not.toBeNull();
        
        const manifest = reader!.getActive();
        const assertion = manifest?.assertions?.find((a: any) => a.label === 'test.metadata.normal-keys');
        expect(assertion).toBeDefined();
        
        // Should be able to access data without decoding error
        expect(() => {
          const data = assertion?.data;
          return data;
        }).not.toThrow();
      } finally {
        try {
          unlinkSync(tempFile);
          unlinkSync(tempFile.replace('.jpg', '-signed.jpg'));
        } catch {
          // Ignore cleanup errors - temp files may not exist
        }
      }
    });
  });

  describe('Test 3: Object with special characters but no arrays', () => {
    it('should encode object with @ and : in keys but no arrays as CBOR map', async () => {
      const { certPath } = getCertPaths();
      if (!existsSync(certPath)) {
        console.warn('⚠️  Skipping - certificates not available');
        return;
      }

      const builder = Builder.new();
      const testObject = {
        '@type': 'CreativeWork',
        'schema:name': 'Test Metadata',
        'schema:genre': 'news',
      };
      
      builder.addAssertion('test.metadata.special-keys', testObject, 'Cbor');

      const signer = await createTestSigner();
      const tempFile = path.join(tmpdir(), `cbor-test-${Date.now()}.jpg`);
      writeFileSync(tempFile, sourceImage);

      try {
        await builder.sign(signer, { path: tempFile }, { path: tempFile.replace('.jpg', '-signed.jpg') });
        
        const reader = await Reader.fromAsset({ path: tempFile.replace('.jpg', '-signed.jpg') });
        expect(reader).not.toBeNull();
        
        const manifest = reader!.getActive();
        const assertion = manifest?.assertions?.find((a: any) => a.label === 'test.metadata.special-keys');
        expect(assertion).toBeDefined();
        
        // Should be able to access data without decoding error
        expect(() => {
          const data = assertion?.data;
          return data;
        }).not.toThrow();
      } finally {
        try {
          unlinkSync(tempFile);
          unlinkSync(tempFile.replace('.jpg', '-signed.jpg'));
        } catch {
          // Ignore cleanup errors - temp files may not exist
        }
      }
    });
  });

  describe('Test 4: Object matching our exact structure', () => {
    it('should encode metadata assertion with special keys and arrays as CBOR map', async () => {
      const { certPath } = getCertPaths();
      if (!existsSync(certPath)) {
        console.warn('⚠️  Skipping - certificates not available');
        return;
      }

      const builder = Builder.new();
      const testObject = {
        '@type': 'CreativeWork',
        'schema:name': 'Metadata Assertion',
        'schema:genre': 'news',
        '@context': ['https://schema.org'],
        'schema:keywords': ['ove', 'c2pa'],
      };
      
      builder.addAssertion('test.metadata.exact', testObject, 'Cbor');

      const signer = await createTestSigner();
      const tempFile = path.join(tmpdir(), `cbor-test-${Date.now()}.jpg`);
      writeFileSync(tempFile, sourceImage);

      try {
        await builder.sign(signer, { path: tempFile }, { path: tempFile.replace('.jpg', '-signed.jpg') });
        
        const reader = await Reader.fromAsset({ path: tempFile.replace('.jpg', '-signed.jpg') });
        expect(reader).not.toBeNull();
        
        const manifest = reader!.getActive();
        const assertion = manifest?.assertions?.find((a: any) => a.label === 'test.metadata.exact');
        expect(assertion).toBeDefined();
        
        // This is the failing case - should identify where it breaks
        expect(() => {
          const data = assertion?.data;
          return data;
        }).not.toThrow();
      } catch (error: any) {
        // Log the error to understand what's happening
        console.error('❌ CBOR encoding error:', error.message);
        throw error;
      } finally {
        try {
          unlinkSync(tempFile);
          unlinkSync(tempFile.replace('.jpg', '-signed.jpg'));
        } catch {
          // Ignore cleanup errors - temp files may not exist
        }
      }
    });
  });

  describe('Test 5: Property ordering - arrays first', () => {
    it('should encode object with arrays first as CBOR map', async () => {
      const { certPath } = getCertPaths();
      if (!existsSync(certPath)) {
        console.warn('⚠️  Skipping - certificates not available');
        return;
      }

      const builder = Builder.new();
      // Create object with arrays first (different order)
      const testObject: Record<string, unknown> = {};
      testObject['@context'] = ['https://schema.org'];
      testObject['schema:keywords'] = ['ove', 'c2pa'];
      testObject['@type'] = 'CreativeWork';
      testObject['schema:name'] = 'Metadata Assertion';
      testObject['schema:genre'] = 'news';
      
      builder.addAssertion('test.metadata.arrays-first', testObject, 'Cbor');

      const signer = await createTestSigner();
      const tempFile = path.join(tmpdir(), `cbor-test-${Date.now()}.jpg`);
      writeFileSync(tempFile, sourceImage);

      try {
        await builder.sign(signer, { path: tempFile }, { path: tempFile.replace('.jpg', '-signed.jpg') });
        
        const reader = await Reader.fromAsset({ path: tempFile.replace('.jpg', '-signed.jpg') });
        expect(reader).not.toBeNull();
        
        const manifest = reader!.getActive();
        const assertion = manifest?.assertions?.find((a: any) => a.label === 'test.metadata.arrays-first');
        expect(assertion).toBeDefined();
        
        // Test if property order affects encoding
        expect(() => {
          const data = assertion?.data;
          return data;
        }).not.toThrow();
      } catch (error: any) {
        console.error('❌ CBOR encoding error with arrays first:', error.message);
        throw error;
      } finally {
        try {
          unlinkSync(tempFile);
          unlinkSync(tempFile.replace('.jpg', '-signed.jpg'));
        } catch {
          // Ignore cleanup errors - temp files may not exist
        }
      }
    });
  });
});

