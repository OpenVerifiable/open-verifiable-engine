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
  type OriginVaultProofOfUploadInput,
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

// Re-export security features
export {
  encryptKey,
  decryptKey,
  saveEncryptedKey,
  loadEncryptedKey,
  type EncryptedKeyData,
  VaultC2PAKeyStorage,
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
  c2paHash?: string;
  formatSupport?: FormatSupportInfo;
  // Additional data for compound flag generation (derived from C2PA manifest)
  actions?: Array<{
    action?: string;
    softwareAgent?: string;
    digitalSourceType?: string | string[];
    digital_source_type?: string | string[];
    [key: string]: unknown;
  }>;
  // Actions from ingredient manifests (previous manifests in the chain)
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
      // Videos (BMFF-based - C2PA spec A.5)
      'video/mp4': '.mp4',
      'video/quicktime': '.mov',
      'video/x-msvideo': '.avi',
      'video/webm': '.webm',
      // Audio (BMFF-based for MP4, ID3 for MP3/FLAC - C2PA spec A.5, A.3.4)
      'audio/mp4': '.m4a', // BMFF-based audio (AAC in MP4 container)
      'audio/mpeg': '.mp3', // ID3-based
      'audio/mp3': '.mp3',
      'audio/flac': '.flac', // ID3-based
      'audio/wav': '.wav', // RIFF-based (C2PA spec A.3.6)
      'audio/x-wav': '.wav',
      'audio/aac': '.aac', // BMFF-based
      // Documents
      'application/pdf': '.pdf',
      // ZIP-based formats (C2PA spec A.6 - manifest in META-INF/content_credential.c2pa)
      'application/zip': '.zip',
      'application/epub+zip': '.epub',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
      'application/vnd.oasis.opendocument.text': '.odt',
      'application/vnd.oasis.opendocument.spreadsheet': '.ods',
      'application/vnd.oasis.opendocument.presentation': '.odp',
      'application/oxps': '.oxps',
      'application/vnd.ms-xpsdocument': '.xps',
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
        if (formatSupport.status === 'spec_only') {
          console.log(`⚠️ C2PA: Format ${mimeType} is in C2PA spec ${formatSupport.specSection} but not yet supported by library`);
        } else {
          console.log(`⚠️ C2PA: Format ${mimeType} is not supported`);
        }
        return { 
          hasManifest: false,
          formatSupport
        };
      }
      
      const ext = this.getExtensionFromMimeType(mimeType);
      const tempFile = join(tmpdir(), `c2pa-read-${Date.now()}${ext}`);
      writeFileSync(tempFile, fileBuffer);

      try {
        const reader = await Reader.fromAsset({ path: tempFile });
        
        if (!reader) {
          console.log('❌ C2PA: No reader created');
          unlinkSync(tempFile);
          return { 
            hasManifest: false,
            formatSupport
          };
        }

        const activeManifest = reader.getActive();

        if (!activeManifest) {
          console.log('❌ C2PA: No active manifest found');
          unlinkSync(tempFile);
          return { 
            hasManifest: false,
            formatSupport
          };
        }
        
        console.log('✅ C2PA: Manifest found!');

        let c2paHash: string | undefined;
        if (activeManifest.assertions) {
          const hashAssertion = activeManifest.assertions.find((a: Record<string, unknown>) => 
            a.label === 'c2pa.hash.data'
          ) as { data?: { hash?: string } } | undefined;
          if (hashAssertion?.data?.hash) {
            c2paHash = hashAssertion.data.hash;
          }
        }

        const signerInfo: { organization?: string; commonName?: string } = {};
        if (activeManifest.signature_info) {
          signerInfo.organization = activeManifest.signature_info.issuer as string | undefined;
          signerInfo.commonName = activeManifest.signature_info.cert_serial_number as string | undefined;
        }

        unlinkSync(tempFile);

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
          try { unlinkSync(tempFile); } catch {
            // Ignore cleanup errors
          }
          return { 
            hasManifest: false,
            formatSupport
          };
        }
        console.log('❌ C2PA: Inner error:', innerError);
        try { unlinkSync(tempFile); } catch {
          // Ignore cleanup errors
        }
        // Don't throw - return gracefully so upload can continue
        return { 
          hasManifest: false,
          formatSupport
        };
      }
    } catch (error) {
      console.log('❌ C2PA: Read failed:', error);
      return { 
        hasManifest: false,
        formatSupport
      };
    }
  }
}
