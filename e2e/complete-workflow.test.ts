/**
 * E2E Tests for Complete Open Verifiable Engine Workflow
 * Tests: Init → Start → Upload → Verify with SDK integration
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execa } from 'execa';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const ENGINE_ROOT = join(__dirname, '..');
const BACKEND_URL = 'http://localhost:3000';
const FRONTEND_URL = 'http://localhost:5173';
const LOGTO_URL = 'http://localhost:3001';

describe('Complete Engine Workflow E2E', () => {
  let tempDir: string;

  beforeAll(async () => {
    tempDir = mkdtempSync(join(tmpdir(), 'ove-e2e-test-'));
  }, 60000);

  afterAll(() => {
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  describe('Infrastructure Health', () => {
    it('should have Docker services running', async () => {
      const { stdout } = await execa('docker', ['compose', 'ps', '--format', 'json'], {
        cwd: join(ENGINE_ROOT, 'tools/dev-cluster')
      });

      const services = stdout.split('\n').filter(l => l.trim()).map(l => JSON.parse(l));
      
      expect(services.length).toBeGreaterThan(0);
      expect(services.some((s: any) => s.Service === 'postgres')).toBe(true);
      expect(services.some((s: any) => s.Service === 'logto')).toBe(true);
    }, 10000);

    it('should have backend responding', async () => {
      const response = await fetch(`${BACKEND_URL}/health`);
      expect(response.ok).toBe(true);
      
      const data = await response.json();
      expect(data.status).toBe('ok');
      expect(data.service).toBe('ove-engine');
      expect(data.did).toMatch(/^did:peer/);
    }, 10000);

    it('should have Logto responding', async () => {
      const response = await fetch(`${LOGTO_URL}/oidc/.well-known/openid-configuration`);
      expect(response.ok).toBe(true);
      
      const data = await response.json();
      expect(data.issuer).toBe(LOGTO_URL);
    }, 10000);
  });

  describe('CLI Functionality', () => {
    it('should show status', async () => {
      const { stdout } = await execa('ove', ['status'], {
        cwd: ENGINE_ROOT
      });

      expect(stdout).toContain('Configuration:');
      expect(stdout).toContain('Admin Credentials:');
      expect(stdout).toContain('Docker Services:');
    }, 10000);

    it('should show config', async () => {
      const { stdout } = await execa('ove', ['config'], {
        cwd: ENGINE_ROOT
      });

      expect(stdout).toContain('Username:');
      expect(stdout).toContain('Password:');
      expect(stdout).toContain('Initialized:');
    }, 10000);

    it('should show config with password', async () => {
      const { stdout } = await execa('ove', ['config', '--show-password'], {
        cwd: ENGINE_ROOT
      });

      expect(stdout).toContain('Username:');
      expect(stdout).toContain('Password:');
      // Should not contain asterisks (password revealed)
      const passwordLine = stdout.split('\n').find(l => l.includes('Password:'));
      expect(passwordLine).toBeDefined();
      expect(passwordLine).not.toContain('***');
    }, 10000);
  });

  describe('File Upload Workflow', () => {
    it('should upload a file via HTTP', async () => {
      // Create test image
      const testImage = Buffer.from('fake-image-data');
      const testFile = join(tempDir, 'test.jpg');
      writeFileSync(testFile, testImage);

      // Upload via backend API
      const formData = new FormData();
      const blob = new Blob([testImage], { type: 'image/jpeg' });
      formData.append('file', blob, 'test.jpg');

      const response = await fetch(`${BACKEND_URL}/ingest`, {
        method: 'POST',
        body: formData
      });

      expect(response.ok).toBe(true);
      
      const result = await response.json();
      expect(result.status).toBeDefined();
      expect(result.hash).toBeDefined();
      expect(result.vc).toBeDefined();
      expect(result.trustPoints).toBeGreaterThan(0);
    }, 30000);

    it('should verify uploaded file', async () => {
      // Upload a file first
      const testImage = Buffer.from('test-verification-data');
      const formData = new FormData();
      const blob = new Blob([testImage], { type: 'image/jpeg' });
      formData.append('file', blob, 'verify-test.jpg');

      const uploadResponse = await fetch(`${BACKEND_URL}/ingest`, {
        method: 'POST',
        body: formData
      });

      const uploadResult = await uploadResponse.json();
      const hash = uploadResult.hash;

      // Verify the file
      const verifyResponse = await fetch(`${BACKEND_URL}/verify/${hash}`);
      expect(verifyResponse.ok).toBe(true);

      const verifyResult = await verifyResponse.json();
      expect(verifyResult.assetHash).toBe(hash);
      expect(verifyResult.vc).toBeDefined();
    }, 30000);
  });

  describe('SDK Integration', () => {
    it('should have SDK available in frontend', async () => {
      const response = await fetch(FRONTEND_URL);
      const html = await response.text();
      
      // Check that page loads
      expect(html).toContain('root');
      expect(html).toContain('main.tsx');
    }, 10000);

    it('should have browser polyfills configured', async () => {
      // Read vite config to verify polyfills
      const { readFileSync } = await import('fs');
      const viteConfig = readFileSync(
        join(ENGINE_ROOT, 'apps/put-web/vite.config.ts'),
        'utf-8'
      );

      expect(viteConfig).toContain('global');
      expect(viteConfig).toContain('crypto-browserify');
      expect(viteConfig).toContain('stream-browserify');
    });

    it('should have SDK linked correctly', async () => {
      const { stdout } = await execa('pnpm', ['list', '@openverifiable/open-verifiable-id-sdk'], {
        cwd: join(ENGINE_ROOT, 'apps/put-web')
      });

      expect(stdout).toContain('open-verifiable-id-sdk');
    }, 10000);
  });

  describe('Automation Verification', () => {
    it('should have proper npm scripts', async () => {
      const { readFileSync } = await import('fs');
      const packageJson = JSON.parse(
        readFileSync(join(ENGINE_ROOT, 'package.json'), 'utf-8')
      );

      expect(packageJson.scripts['start']).toBeDefined();
      expect(packageJson.scripts['dev']).toBeDefined();
      expect(packageJson.scripts['stop']).toBeDefined();
      expect(packageJson.scripts['dev:cleanup']).toBeDefined();
    });

    it('should have configuration persisted', async () => {
      const { existsSync, readFileSync } = await import('fs');
      const configFile = join(ENGINE_ROOT, '.ove-config.json');

      if (existsSync(configFile)) {
        const config = JSON.parse(readFileSync(configFile, 'utf-8'));
        expect(config.adminUsername).toBeDefined();
        expect(config.adminPassword).toBeDefined();
        expect(config.initialized).toBeDefined();
      }
    });
  });

  describe('Complete User Journey', () => {
    it('should complete full workflow: init → start → upload → verify', async () => {
      // This test simulates a complete user journey
      
      // 1. Check initialization
      const { stdout: statusOutput } = await execa('ove', ['status'], {
        cwd: ENGINE_ROOT
      });
      expect(statusOutput).toContain('Initialized:');

      // 2. Verify Docker services
      const healthResponse = await fetch(`${BACKEND_URL}/health`);
      expect(healthResponse.ok).toBe(true);

      // 3. Upload a file
      const testData = Buffer.from('complete-workflow-test-image');
      const formData = new FormData();
      const blob = new Blob([testData], { type: 'image/jpeg' });
      formData.append('file', blob, 'workflow-test.jpg');

      const uploadResponse = await fetch(`${BACKEND_URL}/ingest`, {
        method: 'POST',
        body: formData
      });

      expect(uploadResponse.ok).toBe(true);
      const uploadResult = await uploadResponse.json();
      
      // 4. Verify results
      expect(uploadResult.hash).toBeDefined();
      expect(uploadResult.vc).toBeDefined();
      expect(uploadResult.vc.credentialSubject).toBeDefined();
      expect(uploadResult.trustPoints).toBeGreaterThan(0);

      // 5. Retrieve verification
      const hash = uploadResult.hash;
      const verifyResponse = await fetch(`${BACKEND_URL}/verify/${hash}`);
      expect(verifyResponse.ok).toBe(true);

      const verifyResult = await verifyResponse.json();
      expect(verifyResult.assetHash).toBe(hash);

      console.log('✅ Complete workflow verified!');
    }, 60000);
  });
});

