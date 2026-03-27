/**
 * Trust Report (ISO 21617 / JPEG Trust) — `jpt.report` assertion payload for C2PA manifests.
 */

export interface TrustReportProfileMetadata {
  name?: string;
  version?: string;
  date?: string;
  [key: string]: unknown;
}

export interface TrustReportStatement {
  id?: string;
  value?: boolean;
  report_text?: string;
  title?: string;
  [key: string]: unknown;
}

/**
 * First-class API shape for embedding evaluator output as `jpt.report` (or `ov.trust-report` fallback).
 */
export interface TrustReportInput {
  profile_metadata?: TrustReportProfileMetadata;
  statements?: TrustReportStatement[];
  [key: string]: unknown;
}

export type TrustReportAssertionLabel = 'jpt.report' | 'ov.trust-report';

/**
 * Normalizes Trust Report input into a plain JSON-serializable object for the manifest assertion.
 */
export function formatTrustReportForManifest(input: TrustReportInput): Record<string, unknown> {
  if (input == null || typeof input !== 'object') {
    throw new TypeError('trustReport must be a non-null object');
  }
  return JSON.parse(JSON.stringify(input)) as Record<string, unknown>;
}
