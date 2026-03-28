/**
 * C2PA Reader using @contentauth/c2pa-node v2
 * Supports reading manifests and extracting hashes
 */

import { Reader } from '@contentauth/c2pa-node';
import { writeFileSync, unlinkSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { getFormatSupport, isLibrarySupported, isSpecSupported } from './format-support.js';
import type { FormatSupportInfo } from './format-support.js';

// Re-export format support utilities
export { getFormatSupport, isLibrarySupported, isSpecSupported };
export type { FormatSupportInfo };

// Re-export signer functionality
export { C2paSigner } from './signer.js';
export type { 
  SignerConfig, 
  ManifestBuilderOptions, 
  SigningResult 
} from './signer.js';
export {
  ManifestBuilderFactory,
  type ManifestBuilderInput,
  type IdentityAssertionInput,
  type MetadataAssertionInput,
  type OpenVerifiableProofOfUploadInput,
} from './builder.js';
export {
  AssetProcessor,
  type ProcessAssetOptions,
  type ProcessAssetResult,
} from './processor.js';
export {
  checkPythonAndC2pie,
  type PythonCheckResult,
} from './python-check.js';
export {
  formatTrustReportForManifest,
  type TrustReportInput,
  type TrustReportProfileMetadata,
  type TrustReportStatement,
  type TrustReportAssertionLabel,
} from './trust-report.js';

// Re-export security features
export {
  encryptKey,
  decryptKey,
  saveEncryptedKey,
  loadEncryptedKey,
  type EncryptedKeyData,
  VaultC2PAKeyStorage,
  generateKeyPair,
  createCSR,
  requestCertificate,
  type CSRRequest,
  type SSLConfig,
  DEFAULT_SSLCOM_API_ENDPOINT,
  DEFAULT_SSLCOM_CERTIFICATE_PROFILE_ID,
  DEFAULT_SSLCOM_CONFORMING_PRODUCT_ID,
  SSLCOM_CONFORMANCE_TEST_API_KEY,
  ensureVaultSigningKeys,
  vaultBootstrapOptionsFromEnv,
  type VaultBootstrapLogger,
  type EnsureVaultSigningKeysOptions,
  type VaultBootstrapAction,
  // Key rotation (O.2 requirement)
  rotateKeys,
  rotateVaultKeys,
  rotateFileBasedKeys,
  emergencyRotation,
  checkRotationNeeded,
  checkRotationNeededFromPem,
  checkRotationNeededFromVault,
  vaultPrivateKeyName,
  vaultCertificateName,
  logRotation,
  type KeyRotationOptions,
  type KeyRotationResult,
  type RotationCheckResult,
  getCertRequestApiMode,
  requestCertificateForRotation,
  type CertRequestApiMode
} from './security/index.js';

export interface C2paSummary {
  signer: string | null;
  claims: unknown[];
  history: unknown[];
  hash?: string;
}

export interface C2paManifestResult {
  hasManifest: boolean;
  summary?: C2paSummary;
  activeClaim?: Record<string, unknown>;
  signerInfo?: {
    organization?: string;
    commonName?: string;
  };
  c2paHash: string | null; // Always present, null if hash not found
  formatSupport?: FormatSupportInfo;
  actions?: Array<{
    action?: string;
    softwareAgent?: string;
    digitalSourceType?: string | string[];
    digital_source_type?: string | string[];
    [key: string]: unknown;
  }>;
  ingredientActions?: Array<{
    action?: string;
    softwareAgent?: string;
    digitalSourceType?: string | string[];
    digital_source_type?: string | string[];
    [key: string]: unknown;
  }>;
  claimGenerator?: string;
  signatureInfo?: {
    issuer?: string;
    time?: string;
    alg?: string;
    [key: string]: unknown;
  };
}

export class C2paReader {
  /**
   * Recursively extract actions from all manifests in the manifest store
   * This includes the active manifest and all ingredient manifests
   */
  private extractAllActions(reader: InstanceType<typeof Reader>): {
    activeActions: Array<Record<string, unknown>>;
    ingredientActions: Array<Record<string, unknown>>;
  } {
    const activeActions: Array<Record<string, unknown>> = [];
    const ingredientActions: Array<Record<string, unknown>> = [];
    const visited = new Set<string>();

    try {
      // Get the full manifest store JSON to access all manifests
      const manifestStore = reader.json() as {
        manifests?: Record<string, {
          assertions?: Array<{
            label?: string;
            data?: {
              actions?: Array<Record<string, unknown>>;
            };
            [key: string]: unknown;
          }>;
          ingredients?: Array<{
            active_manifest?: string;
            [key: string]: unknown;
          }>;
          [key: string]: unknown;
        }>;
        active_manifest?: string;
        activeManifest?: string;
        [key: string]: unknown;
      };

      if (!manifestStore?.manifests) {
        return { activeActions, ingredientActions };
      }

      const manifests = manifestStore.manifests;
      const activeManifestLabel = manifestStore.active_manifest || manifestStore.activeManifest;

      // Recursive function to extract actions from a manifest and its ingredients
      const extractActionsFromManifest = (manifestLabel: string, isIngredient: boolean = false): void => {
        if (visited.has(manifestLabel)) {
          return; // Avoid cycles
        }
        visited.add(manifestLabel);

        const manifest = manifests[manifestLabel];
        if (!manifest) {
          return;
        }

        // Extract actions from this manifest
        const actionsAssertion = manifest.assertions?.find((a) => 
          a.label === 'c2pa.actions' || 
          a.label === 'c2pa.actions.v2' ||
          (a.data && typeof a.data === 'object' && 'actions' in (a.data as Record<string, unknown>))
        ) as { data?: { actions?: Array<Record<string, unknown>> } } | undefined;

        const actions = (actionsAssertion?.data?.actions || []) as Array<Record<string, unknown>>;

        if (isIngredient) {
          ingredientActions.push(...actions);
        } else {
          activeActions.push(...actions);
        }

        // Recursively process ingredients
        const ingredients = manifest.ingredients || [];
        for (const ingredient of ingredients) {
          if (ingredient.active_manifest && typeof ingredient.active_manifest === 'string') {
            extractActionsFromManifest(ingredient.active_manifest, true);
          }
        }
      };

      // Start with the active manifest
      if (activeManifestLabel && typeof activeManifestLabel === 'string') {
        extractActionsFromManifest(activeManifestLabel, false);
      }
    } catch (error) {
      console.warn('⚠️ C2PA: Failed to extract ingredient actions:', error);
    }

    return { activeActions, ingredientActions };
  }

  private getExtensionFromMimeType(mimeType: string): string {
    const mimeMap: Record<string, string> = {
      // Images
      'image/jpeg': '.jpg',
      'image/jpg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
      'image/avif': '.avif',
      'image/gif': '.gif',
      'image/svg+xml': '.svg',
      'image/tiff': '.tiff',
      'image/dng': '.dng',
      'image/heic': '.heic',
      'image/heif': '.heif',
      // BMFF video (ISO base media file format)
      'video/mp4': '.mp4',
      'video/quicktime': '.mov',
    };
    return mimeMap[mimeType.toLowerCase()] || '.bin';
  }

  async read(fileBuffer: Buffer, mimeType: string = 'application/octet-stream'): Promise<C2paManifestResult> {
    // Check format support first
    const formatSupport = getFormatSupport(mimeType);
    
    try {
      console.log(`🔍 C2PA: Checking ${fileBuffer.length} byte file (${mimeType})`);
      
      // If format is not library-supported, return early with support info
      if (!formatSupport.librarySupported) {
        console.log(`⚠️ C2PA: Format ${mimeType} is not in the supported MIME list for this build`);
        return { 
          hasManifest: false,
          c2paHash: null,
          formatSupport
        };
      }

      const normalizedMime = mimeType.toLowerCase().trim();
      /** BMFF video: read from memory to avoid large temp files */
      const useVideoBuffer =
        normalizedMime === 'video/mp4' || normalizedMime === 'video/quicktime';

      let tempFile: string | undefined;
      try {
        const reader = useVideoBuffer
          ? await Reader.fromAsset({ buffer: fileBuffer, mimeType: normalizedMime })
          : await (async () => {
              const ext = this.getExtensionFromMimeType(mimeType);
              const path = join(tmpdir(), `c2pa-read-${Date.now()}${ext}`);
              tempFile = path;
              writeFileSync(path, fileBuffer);
              return Reader.fromAsset({ path });
            })();
        
        if (!reader) {
          console.log('❌ C2PA: No reader created');
          if (tempFile) unlinkSync(tempFile);
          return { 
            hasManifest: false,
            c2paHash: null,
            formatSupport
          };
        }

        const activeManifest = reader.getActive();

        if (!activeManifest) {
          console.log('❌ C2PA: No active manifest found');
          
          // Log validation errors to help diagnose the issue
          try {
            const json = reader.json();
            const manifests = (json as any)?.manifests || {};
            const activeLabel = (json as any)?.active_manifest || (json as any)?.activeManifest;
            const validationStatus = (json as any)?.validation_status || [];
            
            console.error('  Active manifest label:', activeLabel);
            console.error('  Manifests keys:', Object.keys(manifests));
            
            if (validationStatus.length > 0) {
              console.error('  Validation errors:', validationStatus.map((v: any) => `${v.code}: ${v.explanation || v.message || ''}`).join(', '));
              console.error('  Full validation status:', JSON.stringify(validationStatus, null, 2));
            }
            
            if (Object.keys(manifests).length === 0) {
              console.error('  ⚠️  Manifest store is empty - signing may have failed silently');
              console.error('  This suggests one of the assertions caused a decode failure');
            } else {
              // Try to see what assertions are in the first manifest
              const manifestKeys = Object.keys(manifests);
              if (manifestKeys.length > 0) {
                const firstManifest = manifests[manifestKeys[0]];
                if (firstManifest?.assertions) {
                  const labels = (firstManifest.assertions as Array<any>)?.map((a: any) => a.label).filter(Boolean);
                  console.error('  First manifest assertion labels (decoded):', labels.join(', '));
                }
              }
            }
          } catch (e: any) {
            console.error('  Error accessing reader.json():', e?.message || e);
          }
          
          if (tempFile) unlinkSync(tempFile);
          return { 
            hasManifest: false,
            c2paHash: null,
            formatSupport
          };
        }
        
        console.log('✅ C2PA: Manifest found!');

        /**
         * Extract hash from c2pa.hash.data assertion
         * 
         * The hash can be stored in multiple locations depending on the C2PA library version
         * and encoding format. We try multiple paths in order of likelihood.
         * 
         * Returns null if hash cannot be found (never undefined).
         */
        const extractHash = (manifest: Record<string, unknown>): string | null => {
          // Helper function to convert hash to hex string
          const hashToHex = (hash: unknown): string | null => {
            if (typeof hash === 'string' && hash.length > 0) {
              return hash;
            } else if (Buffer.isBuffer(hash)) {
              return hash.toString('hex');
            } else if (hash instanceof Uint8Array || (hash && typeof hash === 'object' && 'length' in hash)) {
              return Buffer.from(hash as Uint8Array).toString('hex');
            }
            return null;
          };

          if (!manifest.assertions || !Array.isArray(manifest.assertions)) {
            return null;
          }

          // Search for hash assertion - accept exact match or versioned forms (c2pa.hash.data.v2, etc.)
          const hashAssertion = manifest.assertions.find((a: Record<string, unknown>) => {
            const label = a.label as string;
            return label === 'c2pa.hash.data' || label?.startsWith('c2pa.hash.data');
          }) as { data?: unknown; hash?: unknown } | undefined;

          if (!hashAssertion) {
            return null;
          }

          // Path 1: hashAssertion.hash (direct property on assertion)
          if (hashAssertion.hash) {
            const hash = hashToHex(hashAssertion.hash);
            if (hash) return hash;
          }

          // Path 2: hashAssertion.data paths
          if (hashAssertion.data) {
            const hashData = hashAssertion.data as Record<string, unknown>;
            
            // Path 2a: data.hash (direct) - based on Python schema structure
            // Schema: { "name": "jumbf manifest", "alg": "sha256", "hash": hashed_data (bytes), ... })
            if (hashData.hash) {
              const hash = hashToHex(hashData.hash);
              if (hash) return hash;
          }
            
            // Path 2b: data.metadata.hash (from useC2paUpload pattern)
            if (hashData.metadata && typeof hashData.metadata === 'object') {
              const metadata = hashData.metadata as Record<string, unknown>;
              if (metadata.hash) {
                const hash = hashToHex(metadata.hash);
                if (hash) return hash;
              }
            }
            
            // Path 2c: data.data.hash (nested)
            if (hashData.data && typeof hashData.data === 'object') {
              const nestedData = hashData.data as Record<string, unknown>;
              if (nestedData.hash) {
                const hash = hashToHex(nestedData.hash);
                if (hash) return hash;
              }
            }
            
            // Path 2d: data itself might be the hash (if data is a Buffer/Uint8Array)
            if (Buffer.isBuffer(hashData) || hashData instanceof Uint8Array) {
              return Buffer.from(hashData as Uint8Array).toString('hex');
            }
          }

          return null;
        };

        const c2paHash = extractHash(activeManifest);

        const signerInfo: { organization?: string; commonName?: string } = {};
        if (activeManifest.signature_info) {
          signerInfo.organization = activeManifest.signature_info.issuer as string | undefined;
          signerInfo.commonName = activeManifest.signature_info.cert_serial_number as string | undefined;
        }

        if (tempFile) unlinkSync(tempFile);

        const hashPrefix = c2paHash ? c2paHash.substring(0, 16) : 'none';
        console.log(`✅ C2PA: Hash=${hashPrefix}..., Signer=${signerInfo.organization || 'None'}`);

        // Extract actions from assertions for editing analysis
        const actionsAssertion = activeManifest.assertions?.find((a: Record<string, unknown>) => 
          a.label === 'c2pa.actions' || 
          a.label === 'c2pa.actions.v2' ||
          (a.data && typeof a.data === 'object' && 'actions' in (a.data as Record<string, unknown>))
        ) as { data?: { actions?: Array<Record<string, unknown>> } } | undefined;
        const actions = (actionsAssertion?.data?.actions || []) as Array<Record<string, unknown>>;

        // Recursively extract actions from all ingredient manifests
        const { activeActions, ingredientActions } = this.extractAllActions(reader);

        // Extract claim generator for tool detection
        const manifestData = activeManifest as Record<string, unknown>;
        const claimGenerator = (manifestData.claim_generator || manifestData.claimGenerator || '') as string;

        const summary: C2paSummary = {
          signer: signerInfo.organization || null,
          claims: activeManifest.assertions || [],
          history: activeManifest.ingredients || []
        };
        
        if (c2paHash) {
          summary.hash = c2paHash;
        }

        return {
          hasManifest: true,
          c2paHash,
          activeClaim: activeManifest,
          signerInfo,
          summary,
          formatSupport,
          // Additional data for compound flag generation
          actions: activeActions.length > 0 ? activeActions : actions, // Use extracted actions if available
          ingredientActions, // Actions from all ingredient manifests
          claimGenerator,
          signatureInfo: (activeManifest.signature_info || manifestData.signatureInfo) as Record<string, unknown> | undefined
        };
      } catch (innerError: unknown) {
        // Handle unsupported type errors gracefully
        // The library may not support all C2PA-specified formats yet
        const error = innerError as { message?: string; name?: string };
        if (error?.message?.includes('UnsupportedType') || 
            error?.message?.includes('unsupported') ||
            error?.name === 'UnsupportedType') {
          console.log(`⚠️ C2PA: Format ${mimeType} may not be supported by the library yet (C2PA spec supports it)`);
          if (tempFile) {
            try { unlinkSync(tempFile); } catch {
              // Ignore cleanup errors
            }
          }
          return { 
            hasManifest: false,
            c2paHash: null,
            formatSupport
          };
        }
        console.log('❌ C2PA: Inner error:', innerError);
        if (tempFile) {
          try { unlinkSync(tempFile); } catch {
            // Ignore cleanup errors
          }
        }
        // Don't throw - return gracefully so upload can continue
        return { 
          hasManifest: false,
          c2paHash: null,
          formatSupport
        };
      }
    } catch (error) {
      console.log('❌ C2PA: Read failed:', error);
      return { 
        hasManifest: false,
        c2paHash: null,
        formatSupport
      };
    }
  }
}
