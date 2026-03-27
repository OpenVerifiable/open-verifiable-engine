import { describe, expect, it } from 'vitest';

import {
  buildSizeLimitErrorBody,
  isMultipartFileTooLarge,
  MAX_MULTIPART_FILE_BYTES,
} from '../engine-error-handler.js';

describe('engine-error-handler', () => {
  it('detects FST_REQ_FILE_TOO_LARGE', () => {
    expect(
      isMultipartFileTooLarge({ code: 'FST_REQ_FILE_TOO_LARGE', statusCode: 413 }),
    ).toBe(true);
  });

  it('detects status 413', () => {
    expect(isMultipartFileTooLarge({ statusCode: 413 })).toBe(true);
  });

  it('builds SIZE_001 body', () => {
    const b = buildSizeLimitErrorBody('req-1');
    expect(b.error.code).toBe('SIZE_001');
    expect(b.error.retryable).toBe(false);
    expect(b.error.details?.maxFileBytes).toBe(MAX_MULTIPART_FILE_BYTES);
  });
});
