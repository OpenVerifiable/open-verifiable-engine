/**
 * Format Support Utility
 * 
 * Simplified for images only (C2PA Generator Product minimum viable scope).
 * Focuses on core image formats supported by @contentauth/c2pa-node.
 * 
 * @conformance C2PA Generator Product - Still Image Media Types
 */

export type FormatSupportStatus = 
  | 'fully_supported'  
  | 'spec_only'        // In spec but not library-supported in minimal build
  | 'unsupported'; 

export interface FormatSupportInfo {
  status: FormatSupportStatus;
  mimeType: string;
  specSection?: string;  // C2PA spec section reference
  librarySupported: boolean;
  message?: string;
}

/**
 * Image formats supported for C2PA conformance submission
 * 
 * C2PA Spec Section C.1.7 - Still Image Media Types:
 * - image/jpeg (required for most implementations)
 * - image/png (common web format)
 * - image/webp (modern web format)
 * - image/avif (modern efficient format)
 */
const SUPPORTED_IMAGE_FORMATS = new Set([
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
]);

/**
 * Get format support information for a given MIME type
 * 
 * Simplified for minimal C2PA conformance - images only
 */
export function getFormatSupport(mimeType: string): FormatSupportInfo {
  const normalizedMime = mimeType.toLowerCase().trim();
  
  // Check if it's a supported image format
  if (SUPPORTED_IMAGE_FORMATS.has(normalizedMime)) {
    return {
      status: 'fully_supported',
      mimeType: normalizedMime,
      librarySupported: true,
    };
  }
  
  // Spec-only formats (in C2PA spec but not library-supported in minimal build)
  // C2PA Spec Appendix A.6 - ZIP-based formats
  const specOnlyFormats: Record<string, string> = {
    'application/zip': 'A.6',
    'application/epub+zip': 'A.6',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'A.6',
  };
  
  if (specOnlyFormats[normalizedMime]) {
    return {
      status: 'spec_only',
      mimeType: normalizedMime,
      specSection: specOnlyFormats[normalizedMime],
      librarySupported: false,
      message: `Format ${normalizedMime} is in C2PA spec (${specOnlyFormats[normalizedMime]}) but not supported in minimal build`,
    };
  }
  
  // Unsupported format
  return {
    status: 'unsupported',
    mimeType: normalizedMime,
    librarySupported: false,
    message: `Format ${normalizedMime} is not supported. Minimal build supports images only: ${Array.from(SUPPORTED_IMAGE_FORMATS).join(', ')}`,
  };
}

/**
 * Check if a format is supported by the C2PA library
 */
export function isLibrarySupported(mimeType: string): boolean {
  return getFormatSupport(mimeType).librarySupported;
}

/**
 * Check if a format is defined in the C2PA specification
 * 
 * For minimal build, same as library support (images only)
 */
export function isSpecSupported(mimeType: string): boolean {
  return getFormatSupport(mimeType).status === 'fully_supported';
}

/**
 * Get list of all supported formats
 */
export function getSupportedFormats(): string[] {
  return Array.from(SUPPORTED_IMAGE_FORMATS);
}
