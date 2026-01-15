/**
 * Open Verifiable Engine - Core
 * 
 * Minimal C2PA Engine for conformance (c2pa-minimal branch).
 * This provides C2PA operations only - no storage, VCs, or risk analysis.
 * 
 * The full OVEngine with all features lives in the demo/main branch.
 * 
 * @conformance C2PA Level 1 Generator Product
 */

import { C2paSigner, C2paReader, AssetProcessor, getFormatSupport } from '@ove/c2pa';
import type { ManifestBuilderInput, SignerConfig } from '@ove/c2pa';

export interface OVEngineConfig {
  signer: C2paSigner;
}

/**
 * Open Verifiable Engine
 * 
 * Currently provides C2PA signing and validation (c2pa-minimal branch).
 * Full engine with storage, VCs, and risk analysis will be added in main branch.
 * 
 * @conformance C2PA Generator Product
 */
export class OVEngine {
  private reader = new C2paReader();
  
  constructor(private config: OVEngineConfig) {}

  /**
   * Sign an asset with C2PA manifest
   * 
   * @param fileBuffer - Asset buffer to sign
   * @param mimeType - MIME type of the asset
   * @param options - Manifest builder options
   * @returns Signed asset result with manifest bytes and hash
   */
  async sign(
    fileBuffer: Buffer,
    mimeType: string,
    options?: ManifestBuilderInput
  ) {
    return AssetProcessor.signAsset({
      asset: { buffer: fileBuffer, mimeType },
      signer: this.config.signer,
      manifestOptions: options
    });
  }

  /**
   * Validate an asset's C2PA manifest
   * 
   * @param fileBuffer - Asset buffer to validate
   * @param mimeType - MIME type of the asset
   * @returns Manifest validation result
   */
  async validate(fileBuffer: Buffer, mimeType: string) {
    return this.reader.read(fileBuffer, mimeType);
  }

  /**
   * Check if a MIME type is supported for C2PA operations
   * 
   * @param mimeType - MIME type to check
   * @returns True if supported
   */
  isSupported(mimeType: string): boolean {
    const support = getFormatSupport(mimeType);
    return support?.librarySupported ?? false;
  }
}

/**
 * Helper to create engine with signer config
 * 
 * @param signerConfig - C2PA signer configuration
 * @returns Initialized OVEngine instance
 */
export async function createOVEngine(signerConfig: SignerConfig): Promise<OVEngine> {
  const signer = await C2paSigner.create(signerConfig);
  return new OVEngine({ signer });
}

// Re-export C2PA types for convenience
export type { SignerConfig, ManifestBuilderInput } from '@ove/c2pa';
