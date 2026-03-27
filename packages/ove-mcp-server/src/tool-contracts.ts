/**
 * MCP tool contracts — Storyful / OVE engine integration (M1 design).
 */

export interface SignVideoInput {
  /** Public HTTPS URL to download the unsigned video (BMFF) */
  videoUrl: string;
  /** Optional Trust Report JSON (jpt.report payload) */
  trustReport?: Record<string, unknown>;
  /**
   * When true, include base64 even when larger than OVE_MCP_BASE64_MAX_BYTES
   * (not recommended for large video).
   */
  forceBase64?: boolean;
}

export interface SignVideoOutput {
  ok: boolean;
  signedVideoBase64?: string;
  /** Present when OVE_MCP_PUBLIC_BASE_URL is set — one-time HTTP GET, TTL ~30m */
  signedDownloadUrl?: string;
  downloadExpiresAt?: string;
  manifestSha256?: string;
  error?: string;
}

export interface ValidateManifestInput {
  /** Base64-encoded signed asset bytes */
  signedAssetBase64: string;
  mimeType: string;
}

export interface ValidateManifestOutput {
  ok: boolean;
  hasManifest?: boolean;
  error?: string;
}

export interface CheckHealthOutput {
  ok: boolean;
  status?: unknown;
  error?: string;
}
