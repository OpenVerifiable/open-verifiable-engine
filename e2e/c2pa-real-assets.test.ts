/**
 * E2E Tests with Real C2PA Assets
 * Tests using actual asset-with-manifest.png and asset-without-manifest.png
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

const BACKEND_URL = 'http://localhost:3000';
const ASSETS_DIR = '/home/luke-nispel/apps/OpenVerifiable/open-verifiable-engine';

describe('C2PA Real Assets Tests', () => {
  it('should detect C2PA manifest in asset-with-manifest.png', async () => {
    const imagePath = join(ASSETS_DIR, 'asset-with-manifest.png');
    const imageBuffer = readFileSync(imagePath);
    
    const formData = new FormData();
    const blob = new Blob([imageBuffer], { type: 'image/png' });
    formData.append('file', blob, 'asset-with-manifest.png');

    const response = await fetch(`${BACKEND_URL}/ingest`, {
      method: 'POST',
      body: formData
    });

    expect(response.ok).toBe(true);
    
    const result = await response.json();
    
    // Should detect C2PA manifest
    expect(result.c2paPresent).toBe(true);
    expect(result.c2paHash).toBeDefined();
    expect(result.hash).toBeDefined();
    
    // Should have proper flags
    expect(Array.isArray(result.flags)).toBe(true);
    result.flags.forEach((flag: any) => {
      expect(flag.flagId).toBeDefined();
      expect(flag.severity).toBeDefined();
    });
    
    console.log('✅ C2PA detected in asset-with-manifest.png');
    console.log(`   C2PA Present: ${result.c2paPresent}`);
    console.log(`   C2PA Hash: ${result.c2paHash}`);
    console.log(`   Asset Hash: ${result.hash}`);
    console.log(`   Flags: ${result.flags.map((f: any) => f.flagId).join(', ')}`);
  }, 30000);

  it('should NOT detect C2PA in asset-without-manifest.png', async () => {
    const imagePath = join(ASSETS_DIR, 'asset-without-manifest.png');
    const imageBuffer = readFileSync(imagePath);
    
    const formData = new FormData();
    const blob = new Blob([imageBuffer], { type: 'image/png' });
    formData.append('file', blob, 'asset-without-manifest.png');

    const response = await fetch(`${BACKEND_URL}/ingest`, {
      method: 'POST',
      body: formData
    });

    expect(response.ok).toBe(true);
    
    const result = await response.json();
    
    // Should NOT detect C2PA
    expect(result.c2paPresent).toBe(false);
    expect(result.c2paHash).toBeUndefined();
    expect(result.hash).toBeDefined();
    
    // Should have initial_c2pa_missing flag
    const c2paFlag = result.flags.find((f: any) => f.flagId === 'initial_c2pa_missing');
    expect(c2paFlag).toBeDefined();
    expect(c2paFlag.severity).toBe('warning');
    
    console.log('✅ No C2PA in asset-without-manifest.png (as expected)');
    console.log(`   C2PA Present: ${result.c2paPresent}`);
    console.log(`   Asset Hash: ${result.hash}`);
    console.log(`   Flags: ${result.flags.map((f: any) => f.flagId).join(', ')}`);
  }, 30000);

  it('should verify hash match when client sends C2PA hash', async () => {
    const imagePath = join(ASSETS_DIR, 'asset-with-manifest.png');
    const imageBuffer = readFileSync(imagePath);
    
    const formData = new FormData();
    const blob = new Blob([imageBuffer], { type: 'image/png' });
    formData.append('file', blob, 'asset-with-manifest.png');
    
    // The actual hash from the manifest (extracted from the binary dump)
    // This would normally come from client-side C2PA reading
    const mockClientHash = 'test-hash-from-client';
    formData.append('clientC2paHash', mockClientHash);

    const response = await fetch(`${BACKEND_URL}/ingest`, {
      method: 'POST',
      body: formData
    });

    expect(response.ok).toBe(true);
    
    const result = await response.json();
    
    // Should have hash match result
    expect(result.c2paHashMatch).toBeDefined();
    expect(typeof result.c2paHashMatch).toBe('boolean');
    
    console.log('✅ C2PA hash verification completed');
    console.log(`   Client Hash: ${mockClientHash}`);
    console.log(`   Server Hash: ${result.c2paHash}`);
    console.log(`   Match: ${result.c2paHashMatch}`);
  }, 30000);

  it('should return all flag properties (not empty objects)', async () => {
    const imagePath = join(ASSETS_DIR, 'asset-without-manifest.png');
    const imageBuffer = readFileSync(imagePath);
    
    const formData = new FormData();
    const blob = new Blob([imageBuffer], { type: 'image/png' });
    formData.append('file', blob, 'test.png');

    const response = await fetch(`${BACKEND_URL}/ingest`, {
      method: 'POST',
      body: formData
    });

    const result = await response.json();
    
    // Flags should NOT be empty objects
    expect(Array.isArray(result.flags)).toBe(true);
    expect(result.flags.length).toBeGreaterThan(0);
    
    // Each flag should have all required properties
    result.flags.forEach((flag: any, index: number) => {
      expect(flag.flagId, `Flag ${index} missing flagId`).toBeDefined();
      expect(flag.severity, `Flag ${index} missing severity`).toBeDefined();
      expect(flag.category, `Flag ${index} missing category`).toBeDefined();
      expect(flag.scope, `Flag ${index} missing scope`).toBeDefined();
      expect(flag.details, `Flag ${index} missing details`).toBeDefined();
      
      // Flags should not be empty objects
      const keys = Object.keys(flag);
      expect(keys.length, `Flag ${index} is empty object`).toBeGreaterThan(0);
    });
    
    console.log('✅ Flags have proper structure (not empty objects)');
    console.log(`   Number of flags: ${result.flags.length}`);
    result.flags.forEach((f: any) => {
      console.log(`   - ${f.flagId} (${f.severity}): ${f.details}`);
    });
  }, 30000);
});

