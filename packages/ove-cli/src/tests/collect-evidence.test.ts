/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Evidence Collector Tests
 * 
 * Tests for automated conformance evidence collection from codebase
 */

import { describe, it, expect } from 'vitest';
import { 
  collectEvidence, 
  findConformanceAnnotations, 
  validateEvidenceFiles,
  generateEvidenceMarkdown
} from '../conformance/collect-evidence.js';

describe('Evidence Collector', () => {
  describe('findConformanceAnnotations', () => {
    it('should find @conformance annotations in code', async () => {
      const mockFile = `
/**
 * @conformance O.2
 * @level 1
 * @requirement "Keys encrypted at rest"
 */
export function encryptKey() {}
`;
      
      const annotations = await findConformanceAnnotations(mockFile, 'test.ts');
      
      expect(annotations).toHaveLength(1);
      expect(annotations[0].requirement).toBe('O.2');
      expect(annotations[0].level).toBe('1');
      expect(annotations[0].description).toContain('Keys encrypted');
      expect(annotations[0].file).toBe('test.ts');
    });

    it('should handle multiple annotations in one file', async () => {
      const mockFile = `
/** @conformance O.2 */
export function encrypt() {}

/** @conformance O.3 */
export function scan() {}
`;
      
      const annotations = await findConformanceAnnotations(mockFile, 'test.ts');
      
      expect(annotations).toHaveLength(2);
      expect(annotations[0].requirement).toBe('O.2');
      expect(annotations[1].requirement).toBe('O.3');
    });

    it('should ignore non-conformance comments', async () => {
      const mockFile = `
/** Regular comment */
export function regular() {}

/** @conformance O.2 */
export function conformant() {}
`;
      
      const annotations = await findConformanceAnnotations(mockFile, 'test.ts');
      
      expect(annotations).toHaveLength(1);
    });

    it('should handle missing optional fields', async () => {
      const mockFile = `/** @conformance O.2 */`;
      
      const annotations = await findConformanceAnnotations(mockFile, 'test.ts');
      
      expect(annotations[0].requirement).toBe('O.2');
      expect(annotations[0].level).toBeUndefined();
      expect(annotations[0].description).toBeUndefined();
    });
  });

  describe('validateEvidenceFiles', () => {
    it('should validate all evidence files exist', () => {
      const evidence = [
        {
          requirement: 'O.2',
          files: ['package.json', 'README.md']
        }
      ];
      
      const result = validateEvidenceFiles(evidence);
      
      expect(result.valid).toBe(true);
      expect(result.missing).toHaveLength(0);
    });

    it('should detect missing files', () => {
      const evidence = [
        {
          requirement: 'O.2',
          files: ['/nonexistent/file.ts']
        }
      ];
      
      const result = validateEvidenceFiles(evidence);
      
      expect(result.valid).toBe(false);
      expect(result.missing).toHaveLength(1);
      expect(result.missing[0].file).toBe('/nonexistent/file.ts');
    });

    it('should report which requirement has missing files', () => {
      const evidence = [
        {
          requirement: 'O.2',
          files: ['/missing.ts']
        }
      ];
      
      const result = validateEvidenceFiles(evidence);
      
      expect(result.missing[0].requirement).toBe('O.2');
    });
  });

  describe('generateEvidenceMarkdown', () => {
    it('should generate markdown evidence section', () => {
      const evidence = [
        {
          requirement: 'O.2',
          description: 'Key Protection',
          files: ['key-storage.ts', 'vault-storage.ts']
        }
      ];
      
      const markdown = generateEvidenceMarkdown(evidence);
      
      expect(markdown).toContain('## O.2 - Key Protection');
      expect(markdown).toContain('- `key-storage.ts`');
      expect(markdown).toContain('- `vault-storage.ts`');
    });

    it('should handle multiple requirements', () => {
      const evidence = [
        {
          requirement: 'O.2',
          description: 'Key Protection',
          files: ['key.ts']
        },
        {
          requirement: 'O.3',
          description: 'Vulnerability Management',
          files: ['scan.yml']
        }
      ];
      
      const markdown = generateEvidenceMarkdown(evidence);
      
      expect(markdown).toContain('## O.2');
      expect(markdown).toContain('## O.3');
    });

    it('should format file paths correctly', () => {
      const evidence = [
        {
          requirement: 'O.2',
          description: 'Test',
          files: ['packages/ove-c2pa/src/security/key-storage.ts']
        }
      ];
      
      const markdown = generateEvidenceMarkdown(evidence);
      
      expect(markdown).toContain('`packages/ove-c2pa/src/security/key-storage.ts`');
    });
  });
});

