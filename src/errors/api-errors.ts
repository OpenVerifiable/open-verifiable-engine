/**
 * Structured API errors — OVE engine HTTP layer (not @ove/c2pa package).
 */

export const ErrorCodes = {
  AUTH_001: 'AUTH_001',
  AUTH_002: 'AUTH_002',
  AUTH_003: 'AUTH_003',
  FORMAT_001: 'FORMAT_001',
  FORMAT_002: 'FORMAT_002',
  SIZE_001: 'SIZE_001',
  SIGN_001: 'SIGN_001',
  SIGN_002: 'SIGN_002',
  SIGN_003: 'SIGN_003',
  VALIDATE_001: 'VALIDATE_001',
  RATE_001: 'RATE_001',
  INTERNAL_001: 'INTERNAL_001',
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];

export interface ApiErrorBody {
  error: {
    code: ErrorCode | string;
    message: string;
    requestId?: string;
    details?: Record<string, unknown>;
  };
}
