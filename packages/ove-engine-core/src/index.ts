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

export interface C2PAEngineConfig {
  signer: C2paSigner;
}

/**
 * Minimal C2PA Engine
 * 
 * Provides C2PA signing and validation without storage dependencies.
 * Suitable for stateless C2PA operations and conformance testing.
 * 
 * @conformance C2PA Generator Product
 */
export class C2PAEngine {
  private reader = new C2paReader();
  
  constructor(private config: C2PAEngineConfig) {}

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
 * @returns Initialized C2PAEngine instance
 */
export async function createC2PAEngine(signerConfig: SignerConfig): Promise<C2PAEngine> {
  const signer = await C2paSigner.create(signerConfig);
  return new C2PAEngine({ signer });
}

// Re-export C2PA types for convenience
export type { SignerConfig, ManifestBuilderInput } from '@ove/c2pa';
