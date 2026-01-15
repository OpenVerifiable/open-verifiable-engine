/**
 * Format Support Utility
 * 
 * Categorizes file formats based on C2PA specification support vs library implementation support.
 * The C2PA spec defines many formats, but the underlying libraries may not support all of them yet.
 */

export type FormatSupportStatus = 
  | 'fully_supported'  // Format is supported by both spec and library
  | 'spec_only'        // Format is in C2PA spec but not yet supported by library
  | 'unknown';         // Format not recognized

export interface FormatSupportInfo {
  status: FormatSupportStatus;
  mimeType: string;
  specSection?: string;  // C2PA spec section reference (e.g., "A.6")
  librarySupported: boolean;
  message?: string;
}

/**
 * Formats currently supported by @contentauth/c2pa-node library
 * Based on c2pa-rs supported formats documentation
 */
const LIBRARY_SUPPORTED_FORMATS = new Set([
  // Images (A.3.1, A.3.2, A.3.3, A.3.5, A.3.7)
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/svg+xml',
  'image/tiff',
  'image/dng',
  'image/heic',
  'image/heif',
  'image/avif',
  // Videos - BMFF-based (A.5)
  'video/mp4',
  'video/quicktime',  // .mov
  'video/x-msvideo', // .avi
  'video/avi',
  'video/msvideo',
  'video/webm',
  // Audio - BMFF-based and ID3-based (A.5, A.3.4)
  'audio/mp4',       // .m4a - BMFF-based
  'audio/mpeg',      // .mp3 - ID3-based
  'audio/mp3',
  'audio/wav',       // RIFF-based (A.3.6)
  'audio/x-wav',
  'audio/vnd.wave',
  'audio/wave',
  // Documents
  'application/pdf', // A.4 (read-only)
  // C2PA files
  'application/c2pa',
  'application/x-c2pa-manifest-store',
]);

/**
 * ZIP-based formats defined in C2PA spec A.6 but not yet supported by library
 */
const ZIP_BASED_FORMATS = new Map<string, { section: string; description: string }>([
  ['application/zip', { section: 'A.6', description: 'Generic ZIP archive' }],
  ['application/epub+zip', { section: 'A.6', description: 'EPUB e-book format' }],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', { 
    section: 'A.6', 
    description: 'Office Open XML Word (.docx)' 
  }],
  ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', { 
    section: 'A.6', 
    description: 'Office Open XML Excel (.xlsx)' 
  }],
  ['application/vnd.openxmlformats-officedocument.presentationml.presentation', { 
    section: 'A.6', 
    description: 'Office Open XML PowerPoint (.pptx)' 
  }],
  ['application/vnd.oasis.opendocument.text', { 
    section: 'A.6', 
    description: 'OpenDocument Text (.odt)' 
  }],
  ['application/vnd.oasis.opendocument.spreadsheet', { 
    section: 'A.6', 
    description: 'OpenDocument Spreadsheet (.ods)' 
  }],
  ['application/vnd.oasis.opendocument.presentation', { 
    section: 'A.6', 
    description: 'OpenDocument Presentation (.odp)' 
  }],
  ['application/oxps', { section: 'A.6', description: 'OpenXPS document' }],
  ['application/vnd.ms-xpsdocument', { section: 'A.6', description: 'XPS document' }],
]);

/**
 * Other spec-supported formats that may not be fully supported
 */
const OTHER_SPEC_FORMATS = new Map<string, { section: string; description: string }>([
  ['audio/flac', { section: 'A.3.4', description: 'FLAC audio (ID3-based)' }],
  ['audio/aac', { section: 'A.5', description: 'AAC audio (BMFF-based)' }],
]);

/**
 * Get format support information for a given MIME type
 */
export function getFormatSupport(mimeType: string): FormatSupportInfo {
  const normalizedMime = mimeType.toLowerCase().trim();
  
  // Check if library supports it
  const librarySupported = LIBRARY_SUPPORTED_FORMATS.has(normalizedMime);
  
  // Check if it's a ZIP-based format (spec-supported but not library-supported)
  if (ZIP_BASED_FORMATS.has(normalizedMime)) {
    const info = ZIP_BASED_FORMATS.get(normalizedMime)!;
    return {
      status: 'spec_only',
      mimeType: normalizedMime,
      specSection: info.section,
      librarySupported: false,
      message: `${info.description} is defined in C2PA specification ${info.section} but is not yet supported by the C2PA library. The file will be stored and can be validated once library support is added.`,
    };
  }
  
  // Check other spec formats
  if (OTHER_SPEC_FORMATS.has(normalizedMime)) {
    const info = OTHER_SPEC_FORMATS.get(normalizedMime)!;
    const isSupported = librarySupported;
    return {
      status: isSupported ? 'fully_supported' : 'spec_only',
      mimeType: normalizedMime,
      specSection: info.section,
      librarySupported,
      message: isSupported 
        ? undefined 
        : `${info.description} is defined in C2PA specification ${info.section} but may not be fully supported by the C2PA library yet.`,
    };
  }
  
  // Check if library supports it
  if (librarySupported) {
    return {
      status: 'fully_supported',
      mimeType: normalizedMime,
      librarySupported: true,
    };
  }
  
  // Unknown format
  return {
    status: 'unknown',
    mimeType: normalizedMime,
    librarySupported: false,
    message: `Format ${normalizedMime} is not recognized as a C2PA-supported format.`,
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
 */
export function isSpecSupported(mimeType: string): boolean {
  const support = getFormatSupport(mimeType);
  return support.status === 'fully_supported' || support.status === 'spec_only';
}

