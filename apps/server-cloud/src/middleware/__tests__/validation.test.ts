// @ts-nocheck
import { describe, it, expect } from 'vitest';
import {
  validateFileSize,
  validateMimeType,
  ALLOWED_MIME_TYPES,
  DEFAULT_MAX_FILE_SIZE,
  type ValidationResult,
} from '../validation.js';

describe('Validation Middleware', () => {
  describe('validateFileSize', () => {
    it('should validate file size within limit', () => {
      const result = validateFileSize(1024 * 1024); // 1 MB
      expect(result.valid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should reject files exceeding default size limit', () => {
      const result = validateFileSize(DEFAULT_MAX_FILE_SIZE + 1);
      expect(result.valid).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error?.code).toBe('FILE_TOO_LARGE');
      expect(result.error?.statusCode).toBe(413);
      expect(result.error?.message).toContain('File too large');
      expect(result.error?.message).toContain('100 MB');
    });

    it('should reject files exceeding custom size limit', () => {
      const customMaxSize = 50 * 1024 * 1024; // 50 MB
      const result = validateFileSize(customMaxSize + 1, customMaxSize);
      expect(result.valid).toBe(false);
      expect(result.error?.code).toBe('FILE_TOO_LARGE');
      expect(result.error?.statusCode).toBe(413);
      expect(result.error?.message).toContain('50 MB');
    });

    it('should accept files exactly at the limit', () => {
      const result = validateFileSize(DEFAULT_MAX_FILE_SIZE);
      expect(result.valid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should accept files exactly at custom limit', () => {
      const customMaxSize = 50 * 1024 * 1024; // 50 MB
      const result = validateFileSize(customMaxSize, customMaxSize);
      expect(result.valid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should handle zero byte files', () => {
      const result = validateFileSize(0);
      expect(result.valid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should handle very small files', () => {
      const result = validateFileSize(1);
      expect(result.valid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should format error message correctly for different sizes', () => {
      const customMaxSize = 10 * 1024 * 1024; // 10 MB
      const result = validateFileSize(customMaxSize + 1, customMaxSize);
      expect(result.error?.message).toContain('10 MB');
    });
  });

  describe('validateMimeType', () => {
    it('should validate allowed image MIME types', () => {
      const imageTypes = [
        'image/jpeg',
        'image/jpg',
        'image/png',
        'image/gif',
        'image/webp',
        'image/svg+xml',
        'image/heic',
        'image/heif',
        'image/tiff',
        'image/dng',
      ];

      for (const mimeType of imageTypes) {
        const result = validateMimeType(mimeType);
        expect(result.valid).toBe(true);
        expect(result.error).toBeUndefined();
      }
    });

    it('should validate allowed video MIME types', () => {
      const videoTypes = [
        'video/mp4',
        'video/quicktime',
        'video/x-msvideo',
        'video/webm',
      ];

      for (const mimeType of videoTypes) {
        const result = validateMimeType(mimeType);
        expect(result.valid).toBe(true);
        expect(result.error).toBeUndefined();
      }
    });

    it('should validate allowed audio MIME types', () => {
      const audioTypes = [
        'audio/mpeg',
        'audio/mp3',
        'audio/flac',
        'audio/wav',
        'audio/x-wav',
        'audio/mp4',
        'audio/aac',
      ];

      for (const mimeType of audioTypes) {
        const result = validateMimeType(mimeType);
        expect(result.valid).toBe(true);
        expect(result.error).toBeUndefined();
      }
    });

    it('should validate allowed document MIME types', () => {
      const documentTypes = [
        'application/pdf',
        'application/zip',
        'application/epub+zip',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'application/vnd.oasis.opendocument.text',
        'application/vnd.oasis.opendocument.spreadsheet',
        'application/vnd.oasis.opendocument.presentation',
        'application/oxps',
        'application/vnd.ms-xpsdocument',
      ];

      for (const mimeType of documentTypes) {
        const result = validateMimeType(mimeType);
        expect(result.valid).toBe(true);
        expect(result.error).toBeUndefined();
      }
    });

    it('should reject unsupported MIME types', () => {
      const unsupportedTypes = [
        'text/plain',
        'application/json',
        'application/xml',
        'text/html',
        'application/javascript',
        'image/bmp',
        'video/avi',
        'audio/ogg',
        'application/octet-stream',
      ];

      for (const mimeType of unsupportedTypes) {
        const result = validateMimeType(mimeType);
        expect(result.valid).toBe(false);
        expect(result.error).toBeDefined();
        expect(result.error?.code).toBe('UNSUPPORTED_MEDIA_TYPE');
        expect(result.error?.statusCode).toBe(415);
        expect(result.error?.message).toContain('Unsupported file type');
        expect(result.error?.message).toContain(mimeType);
      }
    });

    it('should reject empty MIME type', () => {
      const result = validateMimeType('');
      expect(result.valid).toBe(false);
      expect(result.error?.code).toBe('UNSUPPORTED_MEDIA_TYPE');
      expect(result.error?.statusCode).toBe(415);
    });

    it('should reject null-like MIME type', () => {
      const result = validateMimeType('null');
      expect(result.valid).toBe(false);
      expect(result.error?.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    });

    it('should validate all types in ALLOWED_MIME_TYPES constant', () => {
      // Ensure all types in the constant are actually valid
      for (const mimeType of ALLOWED_MIME_TYPES) {
        const result = validateMimeType(mimeType);
        expect(result.valid).toBe(true);
      }
    });
  });

  describe('ValidationResult interface', () => {
    it('should return correct structure for valid results', () => {
      const result: ValidationResult = validateFileSize(1000);
      expect(result).toHaveProperty('valid');
      expect(result.valid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should return correct structure for invalid results', () => {
      const result: ValidationResult = validateFileSize(DEFAULT_MAX_FILE_SIZE + 1);
      expect(result).toHaveProperty('valid');
      expect(result.valid).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error).toHaveProperty('message');
      expect(result.error).toHaveProperty('code');
      expect(result.error).toHaveProperty('statusCode');
    });
  });
});




