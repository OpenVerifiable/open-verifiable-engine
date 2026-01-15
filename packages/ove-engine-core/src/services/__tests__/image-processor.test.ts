import { describe, it, expect, vi } from 'vitest';
import { ImageProcessor } from '../image-processor.js';

// Mock sharp and exifr and blockhash-core
vi.mock('sharp', () => {
  return {
    default: vi.fn(() => ({
      metadata: vi.fn().mockResolvedValue({ width: 800, height: 600, format: 'jpeg' }),
      clone: vi.fn().mockReturnThis(),
      resize: vi.fn().mockReturnThis(),
      ensureAlpha: vi.fn().mockReturnThis(),
      raw: vi.fn().mockReturnThis(),
      toBuffer: vi.fn().mockResolvedValue({ 
        data: Buffer.alloc(1024), 
        info: { width: 16, height: 16 } 
      })
    }))
  };
});

vi.mock('exifr', () => ({
  default: {
    parse: vi.fn().mockResolvedValue({ Make: 'TestCam' })
  }
}));

vi.mock('blockhash-core', () => ({
  bmvbhash: vi.fn().mockReturnValue('mock-phash-string')
}));

describe('ImageProcessor', () => {
  const processor = new ImageProcessor();

  it('processes valid image', async () => {
    const result = await processor.analyze(Buffer.from('fake-image'), 'image/jpeg');
    
    expect(result.width).toBe(800);
    expect(result.exif).toEqual({ Make: 'TestCam' });
    expect(result.pHash).toBe('mock-phash-string');
  });

  it('skips non-image mime types', async () => {
    const result = await processor.analyze(Buffer.from('text'), 'text/plain');
    expect(result).toEqual({});
  });
});



