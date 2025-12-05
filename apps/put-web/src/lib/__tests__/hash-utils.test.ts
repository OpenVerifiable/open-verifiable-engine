import { describe, it, expect } from 'vitest';
import { calculateFileHash } from '../hash-utils';

// Helper to create a File with arrayBuffer support for testing
function createTestFile(content: string | Uint8Array, name: string, type: string): File {
  const file = new File([content], name, { type });
  // Polyfill arrayBuffer for jsdom
  if (!file.arrayBuffer) {
    file.arrayBuffer = async () => {
      if (typeof content === 'string') {
        const encoder = new TextEncoder();
        return encoder.encode(content).buffer;
      } else {
        return content.buffer;
      }
    };
  }
  return file;
}

describe('hash-utils', () => {
  describe('calculateFileHash', () => {
    it('should calculate SHA-256 hash of a text file', async () => {
      const content = 'Hello, World!';
      const file = createTestFile(content, 'test.txt', 'text/plain');
      
      const hash = await calculateFileHash(file);
      
      // SHA-256 of "Hello, World!" (verified)
      expect(hash).toBe('dffd6021bb2bd5b0af676290809ec3a53191dd81c7f70a4b28688a362182986f');
      expect(hash).toHaveLength(64); // SHA-256 produces 64 hex characters
    });

    it('should calculate consistent hash for the same file', async () => {
      const content = 'Test content';
      const file1 = createTestFile(content, 'test1.txt', 'text/plain');
      const file2 = createTestFile(content, 'test2.txt', 'text/plain');
      
      const hash1 = await calculateFileHash(file1);
      const hash2 = await calculateFileHash(file2);
      
      expect(hash1).toBe(hash2);
    });

    it('should produce different hashes for different content', async () => {
      const file1 = createTestFile('content1', 'test1.txt', 'text/plain');
      const file2 = createTestFile('content2', 'test2.txt', 'text/plain');
      
      const hash1 = await calculateFileHash(file1);
      const hash2 = await calculateFileHash(file2);
      
      expect(hash1).not.toBe(hash2);
    });

    it('should handle empty file', async () => {
      const file = createTestFile('', 'empty.txt', 'text/plain');
      
      const hash = await calculateFileHash(file);
      
      // SHA-256 of empty string
      expect(hash).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
      expect(hash).toHaveLength(64);
    });

    it('should handle binary file content', async () => {
      // Create a binary file with specific bytes
      const binaryData = new Uint8Array([0x00, 0x01, 0x02, 0x03, 0xFF, 0xFE, 0xFD]);
      const file = createTestFile(binaryData, 'binary.bin', 'application/octet-stream');
      
      const hash = await calculateFileHash(file);
      
      expect(hash).toHaveLength(64);
      // Verify it's a valid hex string
      expect(hash).toMatch(/^[0-9a-f]{64}$/);
    });

    it('should handle large file content', async () => {
      // Create a 1MB file
      const largeContent = 'x'.repeat(1024 * 1024);
      const file = createTestFile(largeContent, 'large.txt', 'text/plain');
      
      const hash = await calculateFileHash(file);
      
      expect(hash).toHaveLength(64);
      expect(hash).toMatch(/^[0-9a-f]{64}$/);
    });

    it('should handle file with special characters', async () => {
      const content = 'Hello, 世界! 🌍\n\t\r';
      const file = createTestFile(content, 'special.txt', 'text/plain');
      
      const hash = await calculateFileHash(file);
      
      expect(hash).toHaveLength(64);
      expect(hash).toMatch(/^[0-9a-f]{64}$/);
    });

    it('should produce deterministic results', async () => {
      const content = 'Deterministic test';
      const file1 = createTestFile(content, 'test.txt', 'text/plain');
      const file2 = createTestFile(content, 'test.txt', 'text/plain');
      const file3 = createTestFile(content, 'test.txt', 'text/plain');
      
      const hashes = await Promise.all([
        calculateFileHash(file1),
        calculateFileHash(file2),
        calculateFileHash(file3),
      ]);
      
      // All hashes should be identical
      expect(hashes[0]).toBe(hashes[1]);
      expect(hashes[1]).toBe(hashes[2]);
    });
  });
});

