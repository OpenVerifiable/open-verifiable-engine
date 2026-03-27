/**
 * Maps Fastify / plugin errors to structured OVE API error bodies.
 */

import type { FastifyError } from 'fastify';

import { ErrorCodes } from '../errors/api-errors.js';

/** Must match multipart `limits.fileSize` in server.ts */
export const MAX_MULTIPART_FILE_BYTES = 100 * 1024 * 1024;

export function isMultipartFileTooLarge(error: unknown): boolean {
  const e = error as FastifyError;
  return e?.code === 'FST_REQ_FILE_TOO_LARGE' || e?.statusCode === 413;
}

export function buildSizeLimitErrorBody(requestId: string | undefined) {
  return {
    error: {
      code: ErrorCodes.SIZE_001,
      message: `Request file exceeds maximum size (${MAX_MULTIPART_FILE_BYTES} bytes)`,
      requestId,
      retryable: false,
      details: { maxFileBytes: MAX_MULTIPART_FILE_BYTES },
    },
  };
}
