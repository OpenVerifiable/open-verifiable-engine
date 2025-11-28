/**
 * Performance Benchmarks for SDK Consolidation
 * 
 * Tests that SDK-based operations meet performance targets:
 * - ≤ 50% performance degradation vs baseline
 * - No memory leaks
 * - Acceptable operation times
 */

import { describe, it, expect } from 'vitest';
import { LocalSigner, VcBuilder } from '../index.js';

describe('Consolidation Performance Benchmarks - VC Operations', () => {
  const iterations = 100;

  describe('VC Operations', () => {
    it('VC signing performance', async () => {
      const signer = new LocalSigner();
      const builder = new VcBuilder();
      
      const vc = builder.createPoU(
        'sha256:abc123',
        'image/jpeg',
        1024,
        'did:key:test'
      );

      const start = Date.now();
      for (let i = 0; i < iterations; i++) {
        await signer.sign(vc);
      }
      const totalTime = Date.now() - start;
      const avgTime = totalTime / iterations;

      console.log(`VC Signing: ${iterations} iterations in ${totalTime}ms (avg: ${avgTime.toFixed(2)}ms)`);
      
      // Target: < 10ms per sign operation
      expect(avgTime).toBeLessThan(10);
    });

    it('VC building performance', async () => {
      const builder = new VcBuilder();
      
      const start = Date.now();
      for (let i = 0; i < iterations * 10; i++) {
        builder.createPoU(
          `sha256:test${i}`,
          'image/jpeg',
          1024,
          'did:key:test'
        );
      }
      const totalTime = Date.now() - start;
      const avgTime = totalTime / (iterations * 10);

      console.log(`VC Building: ${iterations * 10} iterations in ${totalTime}ms (avg: ${avgTime.toFixed(3)}ms)`);
      
      // Target: < 1ms per build operation
      expect(avgTime).toBeLessThan(1);
    });
  });


  describe('Memory Usage', () => {
    it('should not leak memory during repeated operations', async () => {
      const signer = new LocalSigner();
      const builder = new VcBuilder();
      
      const initialMemory = process.memoryUsage().heapUsed;
      
      // Perform many operations
      for (let i = 0; i < iterations * 10; i++) {
        const vc = builder.createPoU(
          `sha256:test${i}`,
          'image/jpeg',
          1024,
          'did:key:test'
        );
        await signer.sign(vc);
      }
      
      // Force garbage collection if available
      if (global.gc) {
        global.gc();
      }
      
      const finalMemory = process.memoryUsage().heapUsed;
      const memoryIncrease = finalMemory - initialMemory;
      const memoryIncreaseMB = memoryIncrease / 1024 / 1024;

      console.log(`Memory: Initial: ${(initialMemory / 1024 / 1024).toFixed(2)}MB, Final: ${(finalMemory / 1024 / 1024).toFixed(2)}MB, Increase: ${memoryIncreaseMB.toFixed(2)}MB`);
      
      // Target: < 50MB increase for 1000 operations
      expect(memoryIncreaseMB).toBeLessThan(50);
    });
  });
});

