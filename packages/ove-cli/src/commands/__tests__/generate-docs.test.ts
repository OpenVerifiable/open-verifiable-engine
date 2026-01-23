/**
 * Tests for generate-docs command
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { generateDocsCommand } from '../generate-docs.js';
import { mkdir } from 'node:fs/promises';
import { fillTemplateToFile } from '../../conformance/fill-template.js';

// Mock dependencies
vi.mock('../../conformance/fill-template.js', () => ({
  fillTemplateToFile: vi.fn(),
}));

vi.mock('node:fs/promises', () => ({
  mkdir: vi.fn(),
}));

vi.mock('chalk', () => {
  const mockChalk = (str: string) => str;
  return {
    default: {
      bold: {
        cyan: mockChalk,
      },
      red: mockChalk,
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

const mockExit = vi.fn();
vi.spyOn(process, 'exit').mockImplementation(mockExit as any);

describe('generateDocsCommand', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockExit.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should generate all documentation templates', async () => {
    (mkdir as any).mockResolvedValue(undefined);
    (fillTemplateToFile as any).mockResolvedValue(undefined);

    await generateDocsCommand({
      config: '.ove-conformance.json',
      output: 'docs',
    });

    // Should create output directory
    expect(mkdir).toHaveBeenCalledWith('docs', { recursive: true });

    // Should generate all 4 templates
    expect(fillTemplateToFile).toHaveBeenCalledTimes(4);
    expect(fillTemplateToFile).toHaveBeenCalledWith(
      'templates/SECURITY_ARCHITECTURE_TEMPLATE.md',
      'docs/SECURITY_ARCHITECTURE.md',
      '.ove-conformance.json'
    );
    expect(fillTemplateToFile).toHaveBeenCalledWith(
      'templates/PRODUCT_DESCRIPTION_TEMPLATE.md',
      'docs/PRODUCT_DESCRIPTION.md',
      '.ove-conformance.json'
    );
    expect(fillTemplateToFile).toHaveBeenCalledWith(
      'templates/TOE_DESCRIPTION_TEMPLATE.md',
      'docs/TOE_DESCRIPTION.md',
      '.ove-conformance.json'
    );
    expect(fillTemplateToFile).toHaveBeenCalledWith(
      'templates/FUNCTIONAL_SPECIFICATION_TEMPLATE.md',
      'docs/FUNCTIONAL_SPECIFICATION.md',
      '.ove-conformance.json'
    );
  });

  it('should handle directory creation errors', async () => {
    (mkdir as any).mockRejectedValue(new Error('Permission denied'));

    try {
      await generateDocsCommand({
        config: '.ove-conformance.json',
        output: 'docs',
      });
    } catch {
      // Expected to throw
    }

    expect(mockExit).toHaveBeenCalledWith(1);
    expect(fillTemplateToFile).not.toHaveBeenCalled();
  });

  it('should handle template filling errors', async () => {
    (mkdir as any).mockResolvedValue(undefined);
    (fillTemplateToFile as any).mockRejectedValue(new Error('Template not found'));

    try {
      await generateDocsCommand({
        config: '.ove-conformance.json',
        output: 'docs',
      });
    } catch {
      // Expected to throw
    }

    expect(mockExit).toHaveBeenCalledWith(1);
  });

  it('should use custom config and output paths', async () => {
    (mkdir as any).mockResolvedValue(undefined);
    (fillTemplateToFile as any).mockResolvedValue(undefined);

    await generateDocsCommand({
      config: 'custom-config.json',
      output: 'custom-output',
    });

    expect(mkdir).toHaveBeenCalledWith('custom-output', { recursive: true });
    expect(fillTemplateToFile).toHaveBeenCalledWith(
      expect.any(String),
      expect.stringContaining('custom-output/'),
      'custom-config.json'
    );
  });

  it('should generate templates in correct order', async () => {
    (mkdir as any).mockResolvedValue(undefined);
    (fillTemplateToFile as any).mockResolvedValue(undefined);

    const callOrder: string[] = [];
    (fillTemplateToFile as any).mockImplementation((template: string) => {
      callOrder.push(template);
      return Promise.resolve();
    });

    await generateDocsCommand({
      config: '.ove-conformance.json',
      output: 'docs',
    });

    // Verify order
    expect(callOrder[0]).toBe('templates/SECURITY_ARCHITECTURE_TEMPLATE.md');
    expect(callOrder[1]).toBe('templates/PRODUCT_DESCRIPTION_TEMPLATE.md');
    expect(callOrder[2]).toBe('templates/TOE_DESCRIPTION_TEMPLATE.md');
    expect(callOrder[3]).toBe('templates/FUNCTIONAL_SPECIFICATION_TEMPLATE.md');
  });

  it('should handle partial template generation failure', async () => {
    (mkdir as any).mockResolvedValue(undefined);
    (fillTemplateToFile as any)
      .mockResolvedValueOnce(undefined) // First succeeds
      .mockRejectedValueOnce(new Error('Template error')); // Second fails

    try {
      await generateDocsCommand({
        config: '.ove-conformance.json',
        output: 'docs',
      });
    } catch {
      // Expected to throw
    }

    expect(mockExit).toHaveBeenCalledWith(1);
  });
});

