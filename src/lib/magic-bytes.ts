import { ErrorCodes } from '../errors/api-errors.js';

/**
 * Validates leading bytes against declared MIME type (FORMAT_002 on mismatch).
 */
export function validateMimeMagic(
  buffer: Buffer,
  mimeType: string,
): { ok: true } | { ok: false; code: typeof ErrorCodes.FORMAT_002; message: string } {
  const m = mimeType.toLowerCase().trim();
  if (buffer.length < 12) {
    return {
      ok: false,
      code: ErrorCodes.FORMAT_002,
      message: 'File too small to inspect format',
    };
  }

  if (m === 'image/jpeg' || m === 'image/jpg') {
    if (buffer[0] !== 0xff || buffer[1] !== 0xd8) {
      return {
        ok: false,
        code: ErrorCodes.FORMAT_002,
        message: 'Declared image/jpeg but bytes are not JPEG',
      };
    }
    return { ok: true };
  }

  if (m === 'image/png') {
    const sig = buffer.subarray(0, 8);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (!sig.equals(png)) {
      return {
        ok: false,
        code: ErrorCodes.FORMAT_002,
        message: 'Declared image/png but bytes are not PNG',
      };
    }
    return { ok: true };
  }

  if (m === 'video/mp4' || m === 'video/quicktime') {
    const boxType = buffer.subarray(4, 8).toString('ascii');
    if (boxType !== 'ftyp') {
      return {
        ok: false,
        code: ErrorCodes.FORMAT_002,
        message: 'Declared BMFF video but ftyp box not found',
      };
    }
    return { ok: true };
  }

  // Other supported image types: skip strict magic (library validates)
  return { ok: true };
}
