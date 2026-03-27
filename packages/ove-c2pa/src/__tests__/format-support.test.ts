/**
 * Format support — still images + BMFF video (MP4 / QuickTime)
 */

import { describe, it, expect } from 'vitest';
import { getFormatSupport, isLibrarySupported, isSpecSupported, getSupportedFormats } from '../format-support.js';

describe('format-support (images + BMFF video)', () => {
  describe('getFormatSupport', () => {
    describe('supported image formats', () => {
      it('should identify JPEG as fully supported', () => {
        const result = getFormatSupport('image/jpeg');
        expect(result.status).toBe('fully_supported');
        expect(result.librarySupported).toBe(true);
        expect(result.mimeType).toBe('image/jpeg');
      });

      it('should identify PNG as fully supported', () => {
        const result = getFormatSupport('image/png');
        expect(result.status).toBe('fully_supported');
        expect(result.librarySupported).toBe(true);
      });

      it('should identify WebP as fully supported', () => {
        const result = getFormatSupport('image/webp');
        expect(result.status).toBe('fully_supported');
        expect(result.librarySupported).toBe(true);
      });

      it('should identify AVIF as fully supported', () => {
        const result = getFormatSupport('image/avif');
        expect(result.status).toBe('fully_supported');
        expect(result.librarySupported).toBe(true);
      });

      it('should identify SVG as fully supported', () => {
        const result = getFormatSupport('image/svg+xml');
        expect(result.status).toBe('fully_supported');
        expect(result.librarySupported).toBe(true);
      });

      it('should support all core image formats', () => {
        const formats = [
          'image/jpeg',
          'image/jpg',
          'image/png',
          'image/webp',
          'image/avif',
          'image/gif',
          'image/tiff',
          'image/heic',
          'image/heif',
          'image/svg+xml',
        ];

        formats.forEach((format) => {
          const result = getFormatSupport(format);
          expect(result.status).toBe('fully_supported');
          expect(result.librarySupported).toBe(true);
        });
      });
    });

    describe('supported BMFF video formats', () => {
      it('should identify video/mp4 as fully supported', () => {
        const result = getFormatSupport('video/mp4');
        expect(result.status).toBe('fully_supported');
        expect(result.librarySupported).toBe(true);
        expect(result.mimeType).toBe('video/mp4');
      });

      it('should identify video/quicktime as fully supported', () => {
        const result = getFormatSupport('video/quicktime');
        expect(result.status).toBe('fully_supported');
        expect(result.librarySupported).toBe(true);
        expect(result.mimeType).toBe('video/quicktime');
      });
    });

    describe('unsupported formats', () => {
      it('should reject other video formats not in the supported set', () => {
        const result = getFormatSupport('video/webm');
        expect(result.status).toBe('unsupported');
        expect(result.librarySupported).toBe(false);
        expect(result.message).toContain('Supported MIME types:');
      });

      it('should reject audio formats', () => {
        const result = getFormatSupport('audio/mpeg');
        expect(result.status).toBe('unsupported');
        expect(result.librarySupported).toBe(false);
      });

      it('should reject PDF', () => {
        const result = getFormatSupport('application/pdf');
        expect(result.status).toBe('unsupported');
        expect(result.librarySupported).toBe(false);
      });

      it('should reject ZIP-based formats', () => {
        const result = getFormatSupport('application/zip');
        expect(result.status).toBe('spec_only');
        expect(result.librarySupported).toBe(false);
        expect(result.specSection).toBe('A.6');
      });

      it('should reject unknown formats', () => {
        const result = getFormatSupport('application/unknown');
        expect(result.status).toBe('unsupported');
        expect(result.librarySupported).toBe(false);
      });
    });

    describe('edge cases', () => {
      it('should handle case-insensitive MIME types', () => {
        const lower = getFormatSupport('image/jpeg');
        const upper = getFormatSupport('IMAGE/JPEG');
        const mixed = getFormatSupport('Image/Jpeg');

        expect(lower.status).toBe(upper.status);
        expect(lower.status).toBe(mixed.status);
        expect(lower.mimeType).toBe('image/jpeg');
        expect(upper.mimeType).toBe('image/jpeg');
        expect(mixed.mimeType).toBe('image/jpeg');
      });

      it('should trim whitespace from MIME types', () => {
        const result = getFormatSupport('  image/png  ');
        expect(result.status).toBe('fully_supported');
        expect(result.mimeType).toBe('image/png');
      });

      it('should handle empty string', () => {
        const result = getFormatSupport('');
        expect(result.status).toBe('unsupported');
        expect(result.mimeType).toBe('');
      });

      it('should handle random text', () => {
        const result = getFormatSupport('not-a-mime-type');
        expect(result.status).toBe('unsupported');
        expect(result.librarySupported).toBe(false);
      });
    });
  });

  describe('isLibrarySupported', () => {
    it('should return true for supported image formats', () => {
      expect(isLibrarySupported('image/jpeg')).toBe(true);
      expect(isLibrarySupported('image/png')).toBe(true);
      expect(isLibrarySupported('image/webp')).toBe(true);
      expect(isLibrarySupported('image/avif')).toBe(true);
      expect(isLibrarySupported('image/svg+xml')).toBe(true);
    });

    it('should return true for supported BMFF video formats', () => {
      expect(isLibrarySupported('video/mp4')).toBe(true);
      expect(isLibrarySupported('video/quicktime')).toBe(true);
    });

    it('should return false for unsupported formats', () => {
      expect(isLibrarySupported('video/webm')).toBe(false);
      expect(isLibrarySupported('audio/mpeg')).toBe(false);
      expect(isLibrarySupported('application/pdf')).toBe(false);
      expect(isLibrarySupported('application/zip')).toBe(false);
    });

    it('should be case-insensitive', () => {
      expect(isLibrarySupported('IMAGE/JPEG')).toBe(true);
      expect(isLibrarySupported('image/jpeg')).toBe(true);
      expect(isLibrarySupported('VIDEO/MP4')).toBe(true);
    });
  });

  describe('isSpecSupported', () => {
    it('should return true for supported image formats', () => {
      expect(isSpecSupported('image/jpeg')).toBe(true);
      expect(isSpecSupported('image/png')).toBe(true);
      expect(isSpecSupported('image/webp')).toBe(true);
      expect(isSpecSupported('image/svg+xml')).toBe(true);
    });

    it('should return true for supported BMFF video formats', () => {
      expect(isSpecSupported('video/mp4')).toBe(true);
      expect(isSpecSupported('video/quicktime')).toBe(true);
    });

    it('should return false for unsupported formats', () => {
      expect(isSpecSupported('video/webm')).toBe(false);
      expect(isSpecSupported('application/zip')).toBe(false);
      expect(isSpecSupported('unknown/format')).toBe(false);
    });

    it('should be case-insensitive', () => {
      expect(isSpecSupported('IMAGE/PNG')).toBe(true);
      expect(isSpecSupported('image/png')).toBe(true);
    });
  });

  describe('getSupportedFormats', () => {
    it('should return list of supported formats', () => {
      const formats = getSupportedFormats();
      expect(formats).toBeInstanceOf(Array);
      expect(formats.length).toBeGreaterThan(0);
      expect(formats).toContain('image/jpeg');
      expect(formats).toContain('image/png');
      expect(formats).toContain('video/mp4');
      expect(formats).toContain('video/quicktime');
    });

    it('should include both image/* and video/mp4, video/quicktime', () => {
      const formats = getSupportedFormats();
      const images = formats.filter((f) => f.startsWith('image/'));
      const videos = formats.filter((f) => f.startsWith('video/'));
      expect(images.length).toBeGreaterThan(0);
      expect(videos).toEqual(expect.arrayContaining(['video/mp4', 'video/quicktime']));
    });
  });

  describe('format support info structure', () => {
    it('should always return a valid FormatSupportInfo object', () => {
      const result = getFormatSupport('image/jpeg');
      expect(result).toHaveProperty('status');
      expect(result).toHaveProperty('mimeType');
      expect(result).toHaveProperty('librarySupported');
    });

    it('should not include messages for fully supported formats', () => {
      const result = getFormatSupport('image/jpeg');
      expect(result.message).toBeUndefined();
    });

    it('should include helpful message for unsupported formats', () => {
      const result = getFormatSupport('audio/mpeg');
      expect(result.message).toBeDefined();
      expect(result.message).toContain('Supported MIME types:');
    });
  });
});
