import { describe, it, expect } from 'vitest';
import {
  getFormatSupport,
  isLibrarySupported,
  isSpecSupported,
} from '../format-support.js';

describe('format-support', () => {
  describe('getFormatSupport', () => {
    describe('fully supported formats', () => {
      it('should identify JPEG as fully supported', () => {
        const result = getFormatSupport('image/jpeg');
        expect(result.status).toBe('fully_supported');
        expect(result.librarySupported).toBe(true);
        expect(result.specSection).toBeUndefined();
        expect(result.message).toBeUndefined();
      });

      it('should identify PNG as fully supported', () => {
        const result = getFormatSupport('image/png');
        expect(result.status).toBe('fully_supported');
        expect(result.librarySupported).toBe(true);
      });

      it('should identify MP4 video as fully supported', () => {
        const result = getFormatSupport('video/mp4');
        expect(result.status).toBe('fully_supported');
        expect(result.librarySupported).toBe(true);
      });

      it('should identify MP3 audio as fully supported', () => {
        const result = getFormatSupport('audio/mpeg');
        expect(result.status).toBe('fully_supported');
        expect(result.librarySupported).toBe(true);
      });

      it('should identify PDF as fully supported', () => {
        const result = getFormatSupport('application/pdf');
        expect(result.status).toBe('fully_supported');
        expect(result.librarySupported).toBe(true);
      });

      it('should handle case-insensitive MIME types', () => {
        const result1 = getFormatSupport('IMAGE/JPEG');
        const result2 = getFormatSupport('image/jpeg');
        expect(result1.status).toBe('fully_supported');
        expect(result2.status).toBe('fully_supported');
        expect(result1.mimeType).toBe('image/jpeg');
        expect(result2.mimeType).toBe('image/jpeg');
      });

      it('should trim whitespace from MIME types', () => {
        const result = getFormatSupport('  image/jpeg  ');
        expect(result.status).toBe('fully_supported');
        expect(result.mimeType).toBe('image/jpeg');
      });
    });

    describe('ZIP-based formats (spec-only)', () => {
      it('should identify generic ZIP as spec-only', () => {
        const result = getFormatSupport('application/zip');
        expect(result.status).toBe('spec_only');
        expect(result.librarySupported).toBe(false);
        expect(result.specSection).toBe('A.6');
        expect(result.message).toContain('Generic ZIP archive');
        expect(result.message).toContain('C2PA specification A.6');
      });

      it('should identify EPUB as spec-only', () => {
        const result = getFormatSupport('application/epub+zip');
        expect(result.status).toBe('spec_only');
        expect(result.librarySupported).toBe(false);
        expect(result.specSection).toBe('A.6');
        expect(result.message).toContain('EPUB e-book format');
      });

      it('should identify DOCX as spec-only', () => {
        const result = getFormatSupport(
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        );
        expect(result.status).toBe('spec_only');
        expect(result.librarySupported).toBe(false);
        expect(result.specSection).toBe('A.6');
        expect(result.message).toContain('Office Open XML Word');
      });

      it('should identify XLSX as spec-only', () => {
        const result = getFormatSupport(
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        expect(result.status).toBe('spec_only');
        expect(result.librarySupported).toBe(false);
        expect(result.specSection).toBe('A.6');
        expect(result.message).toContain('Office Open XML Excel');
      });

      it('should identify PPTX as spec-only', () => {
        const result = getFormatSupport(
          'application/vnd.openxmlformats-officedocument.presentationml.presentation'
        );
        expect(result.status).toBe('spec_only');
        expect(result.librarySupported).toBe(false);
        expect(result.specSection).toBe('A.6');
        expect(result.message).toContain('Office Open XML PowerPoint');
      });

      it('should identify OpenDocument formats as spec-only', () => {
        const odt = getFormatSupport('application/vnd.oasis.opendocument.text');
        const ods = getFormatSupport('application/vnd.oasis.opendocument.spreadsheet');
        const odp = getFormatSupport('application/vnd.oasis.opendocument.presentation');

        expect(odt.status).toBe('spec_only');
        expect(ods.status).toBe('spec_only');
        expect(odp.status).toBe('spec_only');
        expect(odt.specSection).toBe('A.6');
      });

      it('should identify XPS formats as spec-only', () => {
        const oxps = getFormatSupport('application/oxps');
        const xps = getFormatSupport('application/vnd.ms-xpsdocument');

        expect(oxps.status).toBe('spec_only');
        expect(xps.status).toBe('spec_only');
        expect(oxps.specSection).toBe('A.6');
      });
    });

    describe('other spec formats', () => {
      it('should identify FLAC as spec-only (not in library supported list)', () => {
        const result = getFormatSupport('audio/flac');
        expect(result.status).toBe('spec_only');
        expect(result.librarySupported).toBe(false);
        expect(result.specSection).toBe('A.3.4');
        expect(result.message).toContain('FLAC audio');
      });

      it('should identify AAC as spec-only (not in library supported list)', () => {
        const result = getFormatSupport('audio/aac');
        expect(result.status).toBe('spec_only');
        expect(result.librarySupported).toBe(false);
        expect(result.specSection).toBe('A.5');
        expect(result.message).toContain('AAC audio');
      });
    });

    describe('unknown formats', () => {
      it('should identify unknown formats', () => {
        const result = getFormatSupport('application/unknown');
        expect(result.status).toBe('unknown');
        expect(result.librarySupported).toBe(false);
        expect(result.specSection).toBeUndefined();
        expect(result.message).toContain('not recognized');
      });

      it('should handle empty string', () => {
        const result = getFormatSupport('');
        expect(result.status).toBe('unknown');
        expect(result.mimeType).toBe('');
      });

      it('should handle random text', () => {
        const result = getFormatSupport('not-a-mime-type');
        expect(result.status).toBe('unknown');
        expect(result.librarySupported).toBe(false);
      });
    });

    describe('edge cases', () => {
      it('should normalize MIME type to lowercase', () => {
        const result = getFormatSupport('IMAGE/PNG');
        expect(result.mimeType).toBe('image/png');
      });

      it('should handle various image formats', () => {
        const formats = [
          'image/jpeg',
          'image/png',
          'image/gif',
          'image/webp',
          'image/svg+xml',
          'image/tiff',
          'image/dng',
          'image/heic',
          'image/heif',
          'image/avif',
        ];

        formats.forEach((format) => {
          const result = getFormatSupport(format);
          expect(result.status).toBe('fully_supported');
          expect(result.librarySupported).toBe(true);
        });
      });

      it('should handle various video formats', () => {
        const formats = [
          'video/mp4',
          'video/quicktime',
          'video/x-msvideo',
          'video/avi',
          'video/msvideo',
          'video/webm',
        ];

        formats.forEach((format) => {
          const result = getFormatSupport(format);
          expect(result.status).toBe('fully_supported');
          expect(result.librarySupported).toBe(true);
        });
      });

      it('should handle various audio formats', () => {
        const supportedFormats = [
          'audio/mp4',
          'audio/mpeg',
          'audio/mp3',
          'audio/wav',
          'audio/x-wav',
          'audio/vnd.wave',
          'audio/wave',
        ];

        supportedFormats.forEach((format) => {
          const result = getFormatSupport(format);
          expect(result.status).toBe('fully_supported');
          expect(result.librarySupported).toBe(true);
        });
      });
    });
  });

  describe('isLibrarySupported', () => {
    it('should return true for supported formats', () => {
      expect(isLibrarySupported('image/jpeg')).toBe(true);
      expect(isLibrarySupported('image/png')).toBe(true);
      expect(isLibrarySupported('video/mp4')).toBe(true);
      expect(isLibrarySupported('audio/mpeg')).toBe(true);
      expect(isLibrarySupported('application/pdf')).toBe(true);
    });

    it('should return false for ZIP-based formats', () => {
      expect(isLibrarySupported('application/zip')).toBe(false);
      expect(isLibrarySupported('application/epub+zip')).toBe(false);
      expect(
        isLibrarySupported(
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        )
      ).toBe(false);
    });

    it('should return false for unknown formats', () => {
      expect(isLibrarySupported('application/unknown')).toBe(false);
      expect(isLibrarySupported('text/plain')).toBe(false);
    });

    it('should be case-insensitive', () => {
      expect(isLibrarySupported('IMAGE/JPEG')).toBe(true);
      expect(isLibrarySupported('image/jpeg')).toBe(true);
    });
  });

  describe('isSpecSupported', () => {
    it('should return true for fully supported formats', () => {
      expect(isSpecSupported('image/jpeg')).toBe(true);
      expect(isSpecSupported('image/png')).toBe(true);
      expect(isSpecSupported('video/mp4')).toBe(true);
    });

    it('should return true for spec-only formats', () => {
      expect(isSpecSupported('application/zip')).toBe(true);
      expect(isSpecSupported('application/epub+zip')).toBe(true);
      expect(
        isSpecSupported(
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        )
      ).toBe(true);
      expect(isSpecSupported('audio/flac')).toBe(true);
    });

    it('should return false for unknown formats', () => {
      expect(isSpecSupported('application/unknown')).toBe(false);
      expect(isSpecSupported('text/plain')).toBe(false);
    });

    it('should be case-insensitive', () => {
      expect(isSpecSupported('APPLICATION/ZIP')).toBe(true);
      expect(isSpecSupported('application/zip')).toBe(true);
    });
  });

  describe('format support info structure', () => {
    it('should always return a valid FormatSupportInfo object', () => {
      const result = getFormatSupport('image/jpeg');
      expect(result).toHaveProperty('status');
      expect(result).toHaveProperty('mimeType');
      expect(result).toHaveProperty('librarySupported');
      expect(['fully_supported', 'spec_only', 'unknown']).toContain(result.status);
      expect(typeof result.librarySupported).toBe('boolean');
      expect(typeof result.mimeType).toBe('string');
    });

    it('should include spec section for spec-only formats', () => {
      const zipResult = getFormatSupport('application/zip');
      expect(zipResult.specSection).toBe('A.6');

      const epubResult = getFormatSupport('application/epub+zip');
      expect(epubResult.specSection).toBe('A.6');
    });

    it('should include helpful messages for spec-only formats', () => {
      const result = getFormatSupport('application/zip');
      expect(result.message).toBeDefined();
      expect(result.message).toContain('C2PA specification');
      expect(result.message).toContain('not yet supported');
    });

    it('should not include messages for fully supported formats', () => {
      const result = getFormatSupport('image/jpeg');
      expect(result.message).toBeUndefined();
    });
  });
});

