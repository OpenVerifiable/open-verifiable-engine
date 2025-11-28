// File validation constants
export const ALLOWED_MIME_TYPES = [
  // Images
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
  // Videos
  'video/mp4',
  'video/quicktime',
  'video/x-msvideo',
  'video/webm',
  // Audio
  'audio/mpeg',
  'audio/mp3',
  'audio/flac',
  'audio/wav',
  'audio/x-wav',
  'audio/mp4',
  'audio/aac',
  // Documents
  'application/pdf',
  // ZIP-based formats (C2PA spec A.6)
  'application/zip',
  'application/epub+zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', // .pptx
  'application/vnd.oasis.opendocument.text', // .odt
  'application/vnd.oasis.opendocument.spreadsheet', // .ods
  'application/vnd.oasis.opendocument.presentation', // .odp
  'application/oxps', // OpenXPS
  'application/vnd.ms-xpsdocument' // XPS
];

export const DEFAULT_MAX_FILE_SIZE = 100 * 1024 * 1024; // 100 MB

export interface ValidationResult {
  valid: boolean;
  error?: {
    message: string;
    code: string;
    statusCode: number;
  };
}

export function validateFileSize(contentLength: number, maxSize: number = DEFAULT_MAX_FILE_SIZE): ValidationResult {
  if (contentLength > maxSize) {
    return {
      valid: false,
      error: {
        message: `File too large. Maximum size is ${maxSize / (1024 * 1024)} MB`,
        code: 'FILE_TOO_LARGE',
        statusCode: 413
      }
    };
  }
  return { valid: true };
}

export function validateMimeType(mimeType: string): ValidationResult {
  if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
    return {
      valid: false,
      error: {
        message: `Unsupported file type: ${mimeType}`,
        code: 'UNSUPPORTED_MEDIA_TYPE',
        statusCode: 415
      }
    };
  }
  return { valid: true };
}



