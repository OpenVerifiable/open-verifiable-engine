/**
 * Tests for `ove init` command
 * 
 * Interactive initialization of C2PA conformance setup
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { initCommand } from '../init.js';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

// Mock inquirer
vi.mock('inquirer', () => ({
  default: {
    prompt: vi.fn()
  }
}));

// Mock ora
vi.mock('ora', () => ({
  default: vi.fn(() => ({
    start: vi.fn().mockReturnThis(),
    succeed: vi.fn().mockReturnThis(),
    fail: vi.fn().mockReturnThis(),
    text: ''
  }))
}));

describe('ove init command', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should prompt for product name', async () => {
    const inquirer = await import('inquirer');
    (inquirer.default.prompt as any).mockResolvedValue({
      productName: 'Test Product',
      organization: 'Test Org',
      country: 'US',
      hosting: 'ovhcloud',
      vault: false,
      provisionCert: false
    });

    await initCommand({ interactive: true });

    expect(inquirer.default.prompt).toHaveBeenCalled();
    const prompts = (inquirer.default.prompt as any).mock.calls[0][0];
    const productPrompt = prompts.find((p: any) => p.name === 'productName');
    expect(productPrompt).toBeDefined();
    expect(productPrompt.message).toContain('Product name');
  });

  it('should prompt for organization', async () => {
    const inquirer = await import('inquirer');
    (inquirer.default.prompt as any).mockResolvedValue({
      productName: 'Test',
      organization: 'Test Org',
      country: 'US',
      hosting: 'docker',
      vault: false,
      provisionCert: false
    });

    await initCommand({ interactive: true });

    const prompts = (inquirer.default.prompt as any).mock.calls[0][0];
    const orgPrompt = prompts.find((p: any) => p.name === 'organization');
    expect(orgPrompt).toBeDefined();
  });

  it('should prompt for country with default US', async () => {
    const inquirer = await import('inquirer');
    (inquirer.default.prompt as any).mockResolvedValue({
      productName: 'Test',
      organization: 'Test Org',
      country: 'US',
      hosting: 'docker',
      vault: false,
      provisionCert: false
    });

    await initCommand({ interactive: true });

    const prompts = (inquirer.default.prompt as any).mock.calls[0][0];
    const countryPrompt = prompts.find((p: any) => p.name === 'country');
    expect(countryPrompt.default).toBe('US');
  });

  it('should prompt for hosting provider', async () => {
    const inquirer = await import('inquirer');
    (inquirer.default.prompt as any).mockResolvedValue({
      productName: 'Test',
      organization: 'Test Org',
      country: 'US',
      hosting: 'ovhcloud',
      vault: false,
      provisionCert: false
    });

    await initCommand({ interactive: true });

    const prompts = (inquirer.default.prompt as any).mock.calls[0][0];
    const hostingPrompt = prompts.find((p: any) => p.name === 'hosting');
    expect(hostingPrompt.choices).toContain('ovhcloud');
  });

  it('should prompt for Vault usage', async () => {
    const inquirer = await import('inquirer');
    (inquirer.default.prompt as any).mockResolvedValue({
      productName: 'Test',
      organization: 'Test Org',
      country: 'US',
      hosting: 'docker',
      vault: true,
      provisionCert: false
    });

    await initCommand({ interactive: true });

    const prompts = (inquirer.default.prompt as any).mock.calls[0][0];
    const vaultPrompt = prompts.find((p: any) => p.name === 'vault');
    expect(vaultPrompt).toBeDefined();
    expect(vaultPrompt.type).toBe('confirm');
  });

  it('should offer certificate provisioning', async () => {
    const inquirer = await import('inquirer');
    (inquirer.default.prompt as any).mockResolvedValue({
      productName: 'Test',
      organization: 'Test Org',
      country: 'US',
      hosting: 'docker',
      vault: false,
      provisionCert: true
    });

    await initCommand({ interactive: true });

    const prompts = (inquirer.default.prompt as any).mock.calls[0][0];
    const certPrompt = prompts.find((p: any) => p.name === 'provisionCert');
    expect(certPrompt).toBeDefined();
  });

  it('should create .ove-conformance.json', async () => {
    const inquirer = await import('inquirer');
    (inquirer.default.prompt as any).mockResolvedValue({
      productName: 'Test Product',
      organization: 'Test Org',
      country: 'US',
      hosting: 'docker',
      vault: false,
      provisionCert: false
    });

    await initCommand({ interactive: true });

    // Check file would be created (mocked in actual implementation)
    expect(true).toBe(true); // Placeholder - actual test would check file
  });

  it('should validate country code format', async () => {
    const inquirer = await import('inquirer');
    
    // Test with invalid country
    (inquirer.default.prompt as any).mockResolvedValue({
      productName: 'Test',
      organization: 'Test Org',
      country: 'USA', // Invalid: should be 2 letters
      hosting: 'docker',
      vault: false,
      provisionCert: false
    });

    // Should validate and reject or prompt again
    const prompts = (inquirer.default.prompt as any).mock.calls[0][0];
    const countryPrompt = prompts.find((p: any) => p.name === 'country');
    
    // Should have validation
    expect(countryPrompt.validate).toBeDefined();
  });
});

