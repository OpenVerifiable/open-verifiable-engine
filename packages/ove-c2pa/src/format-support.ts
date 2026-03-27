/**
 * Format Support Utility
 *
 * Declares MIME types supported for C2PA signing/validation in this build:
 * still images (C2PA Generator baseline) plus BMFF video (MP4 / QuickTime)
 * via `@contentauth/c2pa-node`.
 *
 * @conformance C2PA Generator Product — Still Image + BMFF Video
 */

export type FormatSupportStatus =
  | 'fully_supported'
  | 'spec_only' // In spec but not library-supported in minimal build
  | 'unsupported';

export interface FormatSupportInfo {
  status: FormatSupportStatus;
  mimeType: string;
  specSection?: string; // C2PA spec section reference
  librarySupported: boolean;
  message?: string;
}

/**
 * Formats supported for C2PA operations in this package.
 *
 * Still image types (C2PA Spec C.1.7) plus ISO BMFF video containers:
 * - video/mp4
 * - video/quicktime
 */
const SUPPORTED_FORMATS = new Set([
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
  'video/mp4',
  'video/quicktime',
]);

function supportedFormatsListForMessage(): string {
  return Array.from(SUPPORTED_FORMATS).sort().join(', ');
}

/**
 * Get format support information for a given MIME type
 */
export function getFormatSupport(mimeType: string): FormatSupportInfo {
  const normalizedMime = mimeType.toLowerCase().trim();

  if (SUPPORTED_FORMATS.has(normalizedMime)) {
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

  return {
    status: 'unsupported',
    mimeType: normalizedMime,
    librarySupported: false,
    message: `Format ${normalizedMime} is not supported. Supported MIME types: ${supportedFormatsListForMessage()}`,
  };
}

/**
 * Check if a format is supported by the C2PA library
 */
export function isLibrarySupported(mimeType: string): boolean {
  return getFormatSupport(mimeType).librarySupported;
}

/**
 * Check if a format is fully supported in this build (library + signing path)
 */
export function isSpecSupported(mimeType: string): boolean {
  return getFormatSupport(mimeType).status === 'fully_supported';
}

/**
 * Get list of all supported MIME types (images + BMFF video in this build)
 */
export function getSupportedFormats(): string[] {
  return Array.from(SUPPORTED_FORMATS).sort();
}
