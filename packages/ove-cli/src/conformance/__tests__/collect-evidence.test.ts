/**
 * Tests for evidence collection functionality
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  findConformanceAnnotations,
  scanDirectory,
  validateEvidenceFiles,
  generateEvidenceMarkdown,
  collectEvidence,
  type ConformanceAnnotation,
  type EvidenceItem,
} from '../collect-evidence.js';
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';

// Mock fs operations
vi.mock('node:fs/promises', () => ({
  readFile: vi.fn(),
  readdir: vi.fn(),
}));

vi.mock('node:fs', () => ({
  existsSync: vi.fn(),
}));

describe('collect-evidence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('findConformanceAnnotations', () => {
    it('should find @conformance annotations with requirement', async () => {
      const content = `
        /**
         * @conformance O.1
         */
        export function test() {}
      `;

      const result = await findConformanceAnnotations(content, 'test.ts');

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        requirement: 'O.1',
        level: undefined,
        description: undefined,
        file: 'test.ts',
        line: 3,
      });
    });

    it('should find annotations with level', async () => {
      const content = `
        /**
         * @conformance O.2
         * @level 1
         */
        export function test() {}
      `;

      const result = await findConformanceAnnotations(content, 'test.ts');

      expect(result).toHaveLength(1);
      expect(result[0].requirement).toBe('O.2');
      expect(result[0].level).toBe('1');
    });

    it('should find annotations with description', async () => {
      const content = `
        /**
         * @conformance O.3
         * @requirement "Vulnerability management"
         */
        export function test() {}
      `;

      const result = await findConformanceAnnotations(content, 'test.ts');

      expect(result).toHaveLength(1);
      expect(result[0].requirement).toBe('O.3');
      expect(result[0].description).toBe('Vulnerability management');
    });

    it('should find multiple annotations in same file', async () => {
      const content = `
        /**
         * @conformance O.1
         */
        export function test1() {}

        /**
         * @conformance O.2
         */
        export function test2() {}
      `;

      const result = await findConformanceAnnotations(content, 'test.ts');

      expect(result).toHaveLength(2);
      expect(result[0].requirement).toBe('O.1');
      expect(result[1].requirement).toBe('O.2');
    });

    it('should ignore invalid @conformance tags', async () => {
      const content = `
        /**
         * @conformance invalid
         * @conformance O.1
         */
        export function test() {}
      `;

      const result = await findConformanceAnnotations(content, 'test.ts');

      expect(result).toHaveLength(1);
      expect(result[0].requirement).toBe('O.1');
    });

    it('should stop at end of comment block', async () => {
      const content = `
        /**
         * @conformance O.1
         * @level 1
         */
        export function test() {}
        /**
         * @conformance O.2
         */
      `;

      const result = await findConformanceAnnotations(content, 'test.ts');

      expect(result).toHaveLength(2);
      expect(result[0].level).toBe('1');
      expect(result[1].level).toBeUndefined();
    });

    it('should return empty array when no annotations found', async () => {
      const content = 'export function test() {}';

      const result = await findConformanceAnnotations(content, 'test.ts');

      expect(result).toEqual([]);
    });
  });

  describe('scanDirectory', () => {
    it('should scan directory and find annotations', async () => {
      const mockEntries = [
        { name: 'file1.ts', isDirectory: () => false, isFile: () => true },
      ];

      (readdir as any).mockResolvedValue(mockEntries);
      (readFile as any).mockResolvedValue(`
        /**
         * @conformance O.1
         */
        export function test() {}
      `);

      const result = await scanDirectory('/test');

      expect(result).toHaveLength(1);
      expect(result[0].requirement).toBe('O.1');
    });

    it('should recursively scan subdirectories', async () => {
      const mockRootEntries = [
        { name: 'subdir', isDirectory: () => true, isFile: () => false },
      ];
      const mockSubEntries = [
        { name: 'file.ts', isDirectory: () => false, isFile: () => true },
      ];

      (readdir as any)
        .mockResolvedValueOnce(mockRootEntries)
        .mockResolvedValueOnce(mockSubEntries);

      (readFile as any).mockResolvedValue(`
        /**
         * @conformance O.2
         */
        export function test() {}
      `);

      const result = await scanDirectory('/test');

      expect(result).toHaveLength(1);
      expect(result[0].requirement).toBe('O.2');
    });

    it('should skip node_modules, dist, .git, coverage directories', async () => {
      const mockEntries = [
        { name: 'node_modules', isDirectory: () => true, isFile: () => false },
        { name: 'dist', isDirectory: () => true, isFile: () => false },
        { name: '.git', isDirectory: () => true, isFile: () => false },
        { name: 'coverage', isDirectory: () => true, isFile: () => false },
        { name: 'src', isDirectory: () => true, isFile: () => false },
      ];
      const mockSrcEntries = [
        { name: 'file.ts', isDirectory: () => false, isFile: () => true },
      ];

      (readdir as any)
        .mockResolvedValueOnce(mockEntries)
        .mockResolvedValueOnce(mockSrcEntries);

      (readFile as any).mockResolvedValue(`
        /**
         * @conformance O.1
         */
        export function test() {}
      `);

      const result = await scanDirectory('/test');

      // Should only find annotation in src, not in skipped directories
      expect(readdir).toHaveBeenCalledTimes(2); // root and src
      expect(result).toHaveLength(1);
    });

    it('should only scan files with specified extensions', async () => {
      const mockEntries = [
        { name: 'file.ts', isDirectory: () => false, isFile: () => true },
        { name: 'file.js', isDirectory: () => false, isFile: () => true },
        { name: 'file.txt', isDirectory: () => false, isFile: () => true },
      ];

      (readdir as any).mockResolvedValue(mockEntries);
      (readFile as any).mockResolvedValue(`
        /**
         * @conformance O.1
         */
        export function test() {}
      `);

      const result = await scanDirectory('/test', ['.ts', '.tsx']);

      // Should only process .ts files
      expect(readFile).toHaveBeenCalledTimes(1);
      expect(result).toHaveLength(1);
    });

    it('should handle file read errors gracefully', async () => {
      const mockEntries = [
        { name: 'file1.ts', isDirectory: () => false, isFile: () => true },
        { name: 'file2.ts', isDirectory: () => false, isFile: () => true },
      ];

      (readdir as any).mockResolvedValue(mockEntries);
      (readFile as any)
        .mockRejectedValueOnce(new Error('Permission denied'))
        .mockResolvedValueOnce(`
          /**
           * @conformance O.1
           */
          export function test() {}
        `);

      const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const result = await scanDirectory('/test');

      expect(consoleWarnSpy).toHaveBeenCalled();
      expect(result).toHaveLength(1); // Only from file2.ts
    });
  });

  describe('validateEvidenceFiles', () => {
    it('should return valid when all files exist', () => {
      const evidence: EvidenceItem[] = [
        {
          requirement: 'O.1',
          description: 'Test',
          files: ['file1.ts', 'file2.ts'],
        },
      ];

      (existsSync as any).mockReturnValue(true);

      const result = validateEvidenceFiles(evidence);

      expect(result.valid).toBe(true);
      expect(result.missing).toEqual([]);
    });

    it('should return invalid when files are missing', () => {
      const evidence: EvidenceItem[] = [
        {
          requirement: 'O.1',
          description: 'Test',
          files: ['file1.ts', 'missing.ts'],
        },
      ];

      (existsSync as any).mockImplementation((path: string) => path === 'file1.ts');

      const result = validateEvidenceFiles(evidence);

      expect(result.valid).toBe(false);
      expect(result.missing).toEqual([
        { requirement: 'O.1', file: 'missing.ts' },
      ]);
    });

    it('should check all files in all evidence items', () => {
      const evidence: EvidenceItem[] = [
        {
          requirement: 'O.1',
          description: 'Test 1',
          files: ['file1.ts'],
        },
        {
          requirement: 'O.2',
          description: 'Test 2',
          files: ['file2.ts', 'file3.ts'],
        },
      ];

      (existsSync as any).mockReturnValue(true);

      const result = validateEvidenceFiles(evidence);

      expect(existsSync).toHaveBeenCalledTimes(3);
      expect(result.valid).toBe(true);
    });
  });

  describe('generateEvidenceMarkdown', () => {
    it('should generate markdown for evidence items', () => {
      const evidence: EvidenceItem[] = [
        {
          requirement: 'O.1',
          description: 'Certificate enrollment',
          files: ['file1.ts', 'file2.ts'],
        },
        {
          requirement: 'O.2',
          description: 'Key protection',
          files: ['file3.ts'],
        },
      ];

      const result = generateEvidenceMarkdown(evidence);

      expect(result).toContain('# Evidence Appendix');
      expect(result).toContain('## O.1 - Certificate enrollment');
      expect(result).toContain('## O.2 - Key protection');
      expect(result).toContain('- `file1.ts`');
      expect(result).toContain('- `file2.ts`');
      expect(result).toContain('- `file3.ts`');
    });

    it('should handle evidence with no files', () => {
      const evidence: EvidenceItem[] = [
        {
          requirement: 'O.1',
          description: 'Test',
          files: [],
        },
      ];

      const result = generateEvidenceMarkdown(evidence);

      expect(result).toContain('## O.1 - Test');
      expect(result).toContain('**Evidence Files**:');
    });

    it('should use requirement as description when description is missing', () => {
      const evidence: EvidenceItem[] = [
        {
          requirement: 'O.1',
          description: 'O.1', // Same as requirement
          files: ['file1.ts'],
        },
      ];

      const result = generateEvidenceMarkdown(evidence);

      expect(result).toContain('## O.1 - O.1');
    });
  });

  describe('collectEvidence', () => {
    it('should collect and group evidence by requirement', async () => {
      const mockEntries = [
        { name: 'file1.ts', isDirectory: () => false, isFile: () => true },
        { name: 'file2.ts', isDirectory: () => false, isFile: () => true },
      ];

      (readdir as any).mockResolvedValue(mockEntries);
      (readFile as any)
        .mockResolvedValueOnce(`
          /**
           * @conformance O.1
           */
          export function test1() {}
        `)
        .mockResolvedValueOnce(`
          /**
           * @conformance O.1
           */
          export function test2() {}
        `);

      (existsSync as any).mockReturnValue(true);

      const result = await collectEvidence('/test');

      expect(result.annotations).toHaveLength(2);
      expect(result.evidence).toHaveLength(1);
      expect(result.evidence[0].requirement).toBe('O.1');
      // Files will be relative paths from process.cwd()
      expect(result.evidence[0].files.length).toBe(2);
      expect(result.evidence[0].files[0]).toContain('file1.ts');
      expect(result.evidence[0].files[1]).toContain('file2.ts');
      expect(result.validation.valid).toBe(true);
    });

    it('should group multiple requirements', async () => {
      const mockEntries = [
        { name: 'file1.ts', isDirectory: () => false, isFile: () => true },
        { name: 'file2.ts', isDirectory: () => false, isFile: () => true },
      ];

      (readdir as any).mockResolvedValue(mockEntries);
      (readFile as any)
        .mockResolvedValueOnce(`
          /**
           * @conformance O.1
           */
          export function test1() {}
        `)
        .mockResolvedValueOnce(`
          /**
           * @conformance O.2
           */
          export function test2() {}
        `);

      (existsSync as any).mockReturnValue(true);

      const result = await collectEvidence('/test');

      expect(result.evidence).toHaveLength(2);
      expect(result.evidence[0].requirement).toBe('O.1');
      expect(result.evidence[1].requirement).toBe('O.2');
    });

    it('should use description from annotation when available', async () => {
      const mockEntries = [
        { name: 'file1.ts', isDirectory: () => false, isFile: () => true },
      ];

      (readdir as any).mockResolvedValue(mockEntries);
      (readFile as any).mockResolvedValue(`
        /**
         * @conformance O.1
         * @requirement "Certificate enrollment"
         */
        export function test() {}
      `);

      (existsSync as any).mockReturnValue(true);

      const result = await collectEvidence('/test');

      expect(result.evidence[0].description).toBe('Certificate enrollment');
    });

    it('should use requirement as description when not provided', async () => {
      const mockEntries = [
        { name: 'file1.ts', isDirectory: () => false, isFile: () => true },
      ];

      (readdir as any).mockResolvedValue(mockEntries);
      (readFile as any).mockResolvedValue(`
        /**
         * @conformance O.1
         */
        export function test() {}
      `);

      (existsSync as any).mockReturnValue(true);

      const result = await collectEvidence('/test');

      expect(result.evidence[0].description).toBe('O.1');
    });

    it('should validate evidence files and report missing', async () => {
      const mockEntries = [
        { name: 'file1.ts', isDirectory: () => false, isFile: () => true },
      ];

      (readdir as any).mockResolvedValue(mockEntries);
      (readFile as any).mockResolvedValue(`
        /**
         * @conformance O.1
         */
        export function test() {}
      `);

      (existsSync as any).mockReturnValue(false); // Files don't exist

      const result = await collectEvidence('/test');

      expect(result.validation.valid).toBe(false);
      expect(result.validation.missing.length).toBeGreaterThan(0);
    });

    it('should deduplicate files in evidence items', async () => {
      const mockEntries = [
        { name: 'file1.ts', isDirectory: () => false, isFile: () => true },
      ];

      (readdir as any).mockResolvedValue(mockEntries);
      (readFile as any).mockResolvedValue(`
        /**
         * @conformance O.1
         */
        export function test1() {}
        /**
         * @conformance O.1
         */
        export function test2() {}
      `);

      (existsSync as any).mockReturnValue(true);

      const result = await collectEvidence('/test');

      // Should only have one file entry even though there are two annotations
      expect(result.evidence[0].files.length).toBe(1);
      expect(result.evidence[0].files[0]).toContain('file1.ts');
    });
  });
});

