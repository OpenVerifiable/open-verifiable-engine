/**
 * Tests for package command
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { packageCommand } from '../package.js';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

// Mock fs operations
vi.mock('node:fs/promises', () => ({
  readFile: vi.fn(),
  writeFile: vi.fn(),
  mkdir: vi.fn(),
  copyFile: vi.fn(),
}));

vi.mock('node:fs', () => ({
  existsSync: vi.fn(),
}));

// Mock chalk and ora
vi.mock('chalk', () => {
  const mockChalk = (str: string) => str;
  return {
    default: {
      bold: {
        cyan: mockChalk,
      },
      red: mockChalk,
      yellow: mockChalk,
      gray: mockChalk,
      green: mockChalk,
    },
  };
});

vi.mock('ora', () => ({
  default: vi.fn(() => ({
    start: vi.fn().mockReturnThis(),
    succeed: vi.fn().mockReturnThis(),
    fail: vi.fn().mockReturnThis(),
    text: '',
  })),
}));

// Mock process.exit
const mockExit = vi.fn();
vi.spyOn(process, 'exit').mockImplementation(mockExit as any);

describe('packageCommand', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockExit.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should create submission package with all required documents', async () => {
    const requiredDocs = [
      'docs/SECURITY_ARCHITECTURE.md',
      'docs/PRODUCT_DESCRIPTION.md',
      'docs/TOE_DESCRIPTION.md',
      'docs/FUNCTIONAL_SPECIFICATION.md',
    ];

    // All required docs exist
    (existsSync as any).mockImplementation((path: string) => {
      return requiredDocs.includes(path) || 
             path === '.ove-conformance.json' ||
             path.startsWith('.github/workflows/') ||
             path.startsWith('packages/') ||
             path === 'docker-compose.yml' ||
             path === 'Dockerfile' ||
             path === 'Caddyfile';
    });

    // Setup mocks - getProductName reads config first, then docs are read
    let readCallCount = 0;
    (readFile as any).mockImplementation((path: string) => {
      readCallCount++;
      if (path === '.ove-conformance.json') {
        return Promise.resolve(JSON.stringify({
          product: { name: 'Test Product' },
        }));
      }
      return Promise.resolve('content');
    });
    (mkdir as any).mockResolvedValue(undefined);
    (writeFile as any).mockResolvedValue(undefined);
    (copyFile as any).mockResolvedValue(undefined);

    await packageCommand({ output: 'c2pa-submission' });

    // Should create directories
    expect(mkdir).toHaveBeenCalledWith('c2pa-submission', { recursive: true });
    expect(mkdir).toHaveBeenCalledWith('c2pa-submission/evidence', { recursive: true });
    expect(mkdir).toHaveBeenCalledWith('c2pa-submission/demonstration-assets', { recursive: true });

    // Should copy all required docs
    for (const doc of requiredDocs) {
      expect(readFile).toHaveBeenCalledWith(doc, 'utf8');
    }

    // Should create README (check that it was called with README.txt)
    const readmeCalls = (writeFile as any).mock.calls.filter((call: any[]) => 
      call[0] === 'c2pa-submission/README.txt'
    );
    expect(readmeCalls.length).toBeGreaterThan(0);
    expect(readmeCalls[0][1]).toContain('C2PA Conformance Submission');
  });

  it('should exit with code 1 when required documents are missing', async () => {
    (existsSync as any).mockReturnValue(false);

    await packageCommand({ output: 'c2pa-submission' });

    expect(mockExit).toHaveBeenCalledWith(1);
    expect(mkdir).not.toHaveBeenCalled();
  });

  it('should copy evidence files when they exist', async () => {
    const requiredDocs = [
      'docs/SECURITY_ARCHITECTURE.md',
      'docs/PRODUCT_DESCRIPTION.md',
      'docs/TOE_DESCRIPTION.md',
      'docs/FUNCTIONAL_SPECIFICATION.md',
    ];

    (existsSync as any).mockImplementation((path: string) => {
      return requiredDocs.includes(path) || 
             path === '.github/workflows/c2pa-security.yml' ||
             path === 'packages/ove-c2pa/src/security/key-storage.ts' ||
             path === 'docker-compose.yml';
    });

    (readFile as any).mockResolvedValue('content');
    (mkdir as any).mockResolvedValue(undefined);
    (writeFile as any).mockResolvedValue(undefined);

    // Mock getProductName
    (readFile as any).mockResolvedValueOnce(JSON.stringify({
      product: { name: 'Test Product' },
    }));

    await packageCommand({ output: 'c2pa-submission' });

    // Should copy evidence files
    expect(readFile).toHaveBeenCalledWith('.github/workflows/c2pa-security.yml', 'utf8');
    expect(readFile).toHaveBeenCalledWith('packages/ove-c2pa/src/security/key-storage.ts', 'utf8');
    expect(readFile).toHaveBeenCalledWith('docker-compose.yml', 'utf8');
  });

  it('should skip evidence files that do not exist', async () => {
    const requiredDocs = [
      'docs/SECURITY_ARCHITECTURE.md',
      'docs/PRODUCT_DESCRIPTION.md',
      'docs/TOE_DESCRIPTION.md',
      'docs/FUNCTIONAL_SPECIFICATION.md',
    ];

    (existsSync as any).mockImplementation((path: string) => {
      return requiredDocs.includes(path);
    });

    (readFile as any).mockResolvedValue('content');
    (mkdir as any).mockResolvedValue(undefined);
    (writeFile as any).mockResolvedValue(undefined);

    // Mock getProductName
    (readFile as any).mockResolvedValueOnce(JSON.stringify({
      product: { name: 'Test Product' },
    }));

    await packageCommand({ output: 'c2pa-submission' });

    // Should not try to read non-existent evidence files
    expect(readFile).not.toHaveBeenCalledWith('.github/workflows/c2pa-security.yml', 'utf8');
  });

  it('should copy demonstration assets when they exist', async () => {
    const requiredDocs = [
      'docs/SECURITY_ARCHITECTURE.md',
      'docs/PRODUCT_DESCRIPTION.md',
      'docs/TOE_DESCRIPTION.md',
      'docs/FUNCTIONAL_SPECIFICATION.md',
    ];

    (existsSync as any).mockImplementation((path: string) => {
      return requiredDocs.includes(path) ||
             path === 'examples/verified-cred-not-watermarked.png';
    });

    (readFile as any).mockResolvedValue('content');
    (mkdir as any).mockResolvedValue(undefined);
    (writeFile as any).mockResolvedValue(undefined);
    (copyFile as any).mockResolvedValue(undefined);

    // Mock getProductName
    (readFile as any).mockResolvedValueOnce(JSON.stringify({
      product: { name: 'Test Product' },
    }));

    await packageCommand({ output: 'c2pa-submission' });

    expect(copyFile).toHaveBeenCalledWith(
      'examples/verified-cred-not-watermarked.png',
      'c2pa-submission/demonstration-assets/verified-cred-not-watermarked.png'
    );
  });

  it('should handle errors during packaging', async () => {
    const requiredDocs = [
      'docs/SECURITY_ARCHITECTURE.md',
      'docs/PRODUCT_DESCRIPTION.md',
      'docs/TOE_DESCRIPTION.md',
      'docs/FUNCTIONAL_SPECIFICATION.md',
    ];

    (existsSync as any).mockImplementation((path: string) => {
      return requiredDocs.includes(path);
    });

    (readFile as any).mockRejectedValue(new Error('Read failed'));
    (mkdir as any).mockResolvedValue(undefined);

    await packageCommand({ output: 'c2pa-submission' });

    expect(mockExit).toHaveBeenCalledWith(1);
  });

  it('should use default product name when config file is missing', async () => {
    const requiredDocs = [
      'docs/SECURITY_ARCHITECTURE.md',
      'docs/PRODUCT_DESCRIPTION.md',
      'docs/TOE_DESCRIPTION.md',
      'docs/FUNCTIONAL_SPECIFICATION.md',
    ];

    (existsSync as any).mockImplementation((path: string) => {
      return requiredDocs.includes(path);
    });

    (readFile as any)
      .mockRejectedValueOnce(new Error('Config not found')) // getProductName fails
      .mockResolvedValue('content'); // Other reads succeed

    (mkdir as any).mockResolvedValue(undefined);
    (writeFile as any).mockResolvedValue(undefined);

    await packageCommand({ output: 'c2pa-submission' });

    // Should still create README with default name
    expect(writeFile).toHaveBeenCalledWith(
      'c2pa-submission/README.txt',
      expect.stringContaining('Open Verifiable Engine'),
      'utf8'
    );
  });

  it('should extract filename correctly from paths', async () => {
    const requiredDocs = [
      'docs/SECURITY_ARCHITECTURE.md',
      'docs/PRODUCT_DESCRIPTION.md',
      'docs/TOE_DESCRIPTION.md',
      'docs/FUNCTIONAL_SPECIFICATION.md',
    ];

    (existsSync as any).mockImplementation((path: string) => {
      return requiredDocs.includes(path);
    });

    (readFile as any).mockResolvedValue('content');
    (mkdir as any).mockResolvedValue(undefined);
    (writeFile as any).mockResolvedValue(undefined);

    // Mock getProductName
    (readFile as any).mockResolvedValueOnce(JSON.stringify({
      product: { name: 'Test Product' },
    }));

    await packageCommand({ output: 'c2pa-submission' });

    // Should write files with correct names
    expect(writeFile).toHaveBeenCalledWith(
      'c2pa-submission/SECURITY_ARCHITECTURE.md',
      'content',
      'utf8'
    );
    expect(writeFile).toHaveBeenCalledWith(
      'c2pa-submission/PRODUCT_DESCRIPTION.md',
      'content',
      'utf8'
    );
  });
});

