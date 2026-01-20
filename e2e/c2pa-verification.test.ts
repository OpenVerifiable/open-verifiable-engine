/**
 * E2E Tests for C2PA Dual-Verification
 * Tests both client-side and server-side C2PA reading
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

const BACKEND_URL = 'http://localhost:3000';
const EXAMPLE_ASSETS = '/home/luke-nispel/apps/ContentAuth/example-assets/images';

describe('C2PA Dual-Verification E2E', () => {
  it('should detect C2PA manifest in ChatGPT image', async () => {
    const imagePath = join(EXAMPLE_ASSETS, 'ChatGPT_Image.png');
    const imageBuffer = readFileSync(imagePath);
    
    const formData = new FormData();
    const blob = new Blob([imageBuffer], { type: 'image/png' });
    formData.append('file', blob, 'ChatGPT_Image.png');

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
    
    console.log('✅ C2PA detected in ChatGPT_Image.png');
    console.log(`   C2PA Hash: ${result.c2paHash}`);
    console.log(`   Asset Hash: ${result.hash}`);
  }, 30000);

  it('should verify C2PA hash match between client and server', async () => {
    const imagePath = join(EXAMPLE_ASSETS, 'car-es-Ps-Cr.jpg');
    const imageBuffer = readFileSync(imagePath);
    
    const formData = new FormData();
    const blob = new Blob([imageBuffer], { type: 'image/jpeg' });
    formData.append('file', blob, 'car-es-Ps-Cr.jpg');
    
    // Simulate client sending hash
    formData.append('clientC2paHash', 'test-hash-from-client');

    const response = await fetch(`${BACKEND_URL}/ingest`, {
      method: 'POST',
      body: formData
    });

    expect(response.ok).toBe(true);
    
    const result = await response.json();
    
    // Should have verification result
    expect(result.c2paHashMatch).toBeDefined();
    
    console.log('✅ C2PA hash verification completed');
    console.log(`   Match: ${result.c2paHashMatch}`);
  }, 30000);

  it('should not find C2PA in regular images', async () => {
    // Use crater-lake.jpeg which has no C2PA
    const imagePath = join(EXAMPLE_ASSETS, 'crater-lake.jpeg');
    const imageBuffer = readFileSync(imagePath);
    
    const formData = new FormData();
    const blob = new Blob([imageBuffer], { type: 'image/jpeg' });
    formData.append('file', blob, 'crater-lake.jpeg');

    const response = await fetch(`${BACKEND_URL}/ingest`, {
      method: 'POST',
      body: formData
    });

    const result = await response.json();
    
    // Should NOT detect C2PA
    expect(result.c2paPresent).toBe(false);
    expect(result.c2paHash).toBeUndefined();
    
    // Should have hash from our computation
    expect(result.hash).toBeDefined();
    
    // Should have initial_c2pa_missing flag
    expect(result.flags.some((f: any) => f.flagId === 'initial_c2pa_missing')).toBe(true);
    
    console.log('✅ Regular image correctly identified as no C2PA');
  }, 30000);

  it('should return proper risk flags with c2paPresent field', async () => {
    // Use a real image without C2PA
    const imagePath = join(EXAMPLE_ASSETS, 'crater-lake.jpeg');
    const imageBuffer = readFileSync(imagePath);
    
    const formData = new FormData();
    const blob = new Blob([imageBuffer], { type: 'image/jpeg' });
    formData.append('file', blob, 'crater-lake.jpeg');

    const response = await fetch(`${BACKEND_URL}/ingest`, {
      method: 'POST',
      body: formData
    });

    const result = await response.json();
    
    // Check flags have proper structure
    expect(Array.isArray(result.flags)).toBe(true);
    
    result.flags.forEach((flag: any) => {
      expect(flag.flagId).toBeDefined();
      expect(flag.severity).toBeDefined();
      expect(flag.category).toBeDefined();
      expect(flag.scope).toBeDefined();
    });
    
    console.log('✅ Risk flags have proper structure');
    console.log(`   Flags: ${result.flags.map((f: any) => f.flagId).join(', ')}`);
  }, 30000);
});

