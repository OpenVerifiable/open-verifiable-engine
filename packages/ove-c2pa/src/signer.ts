/**
 * C2PA Signer Service
 * Implements Story 5.4: Manifest Signing
 * 
 * Provides functionality to sign C2PA manifests using local certificates and keys.
 * Supports both file-based and buffer-based signing operations.
 */

import { LocalSigner, Builder, Reader, type SigningAlg, Trustmark } from '@contentauth/c2pa-node';
import type { Manifest, BuilderIntent } from '@contentauth/c2pa-types';
import type { SourceAsset, DestinationAsset } from '@contentauth/c2pa-node';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';

// Type for Vault manager to avoid circular dependency
interface VaultConfigManagerLike {
  get(key: string, defaultValue?: string, secret?: boolean): Promise<string | undefined>;
  set(key: string, value: string, secret?: boolean): Promise<void>;
}

const PACKAGE_ROOT = path.resolve(
  fileURLToPath(new URL('.', import.meta.url)),
  '..',
);
const DEFAULT_CERT_PATH = path.resolve(
  PACKAGE_ROOT,
  'tests/fixtures/certs/certificate.pem',
);
const DEFAULT_PRIVATE_KEY_PATH = path.resolve(
  PACKAGE_ROOT,
  'tests/fixtures/certs/private_key.pk8.pem',
);
const DEFAULT_RSA_CERT_PATH = path.resolve(
  PACKAGE_ROOT,
  'tests/fixtures/certs/rsa_certificate.pem',
);
const DEFAULT_RSA_PRIVATE_KEY_PATH = path.resolve(
  PACKAGE_ROOT,
  'tests/fixtures/certs/rsa_private_key.pk8.pem',
);
const DEFAULT_SIGNING_ALG: SigningAlg = 'es256';
const PYTHON_SCRIPT_PATH = path.resolve(
  PACKAGE_ROOT,
  'python/sign_pdf.py',
);
const VENV_PYTHON_PATH = path.resolve(
  PACKAGE_ROOT,
  '.venv/bin/python3',
);

/**
 * Resolves the Python path to use, checking for local venv first
 */
function resolvePythonPath(providedPath?: string): string {
  // If a path is explicitly provided and it's not the default, use it
  if (providedPath && providedPath !== 'python3') {
    return providedPath;
  }

  // Check for local venv in the package directory
  if (existsSync(VENV_PYTHON_PATH)) {
    return VENV_PYTHON_PATH;
  }

  // Fall back to system python3
  return providedPath || 'python3';
}

export interface SignerConfig {
  /** Path to the certificate file (PEM format) */
  certificatePath?: string;
  /** Path to the private key file (PEM format, PKCS#8) - DEV ONLY */
  privateKeyPath?: string;
  /** Path to encrypted private key file (Level 1 compliant) */
  encryptedKeyPath?: string;
  /** Raw PEM contents for certificate */
  certificatePem?: Buffer | string;
  /** Raw PEM contents for private key */
  privateKeyPem?: Buffer | string;
  /** Vault key ID for loading from HashiCorp Vault (Level 1+ compliant) */
  vaultKeyId?: string;
  /** Vault manager instance for key retrieval */
  vaultManager?: VaultConfigManagerLike;
  /** Signing algorithm to use */
  algorithm?: SigningAlg;
  /** Optional TSA (Time Stamping Authority) URL for timestamping */
  tsaUrl?: string;
  /** Optional path to Python executable (defaults to 'python3', auto-detects .venv) */
  pythonPath?: string;
  /** Allow plaintext keys (NOT Level 1 compliant - for development/testing only) */
  allowPlaintextKeys?: boolean;
}

export interface ManifestBuilderOptions {
  /** Claim generator identifier (e.g., "OpenVerifiable Engine/1.0") */
  claimGenerator?: string;
  /** Title for the manifest */
  title?: string;
  /** Format/MIME type of the asset */
  format?: string;
  /** Instance ID (unique identifier for this manifest) */
  instanceId?: string;
  /** Vendor identifier */
  vendor?: string;
  /** Custom assertions to add */
  assertions?: Array<{
    label: string;
    data: unknown;
    kind?: 'Cbor' | 'Json' | 'Binary' | 'Uri';
  }>;
  /** Intent of the manifest (e.g., "edit", "review") */
  intent?: string;
  /** Watermark ID (binary string or identifier) */
  watermarkId?: string;
  /** Whether the asset has a watermark */
  hasWatermark?: boolean;
  /** Watermark data */
  watermark?: string;
  /** Soft binding indicator */
  softBinding?: boolean;
  /** TrustMark variant: P (Original), Q (Quality), or B (Compact) */
  trustmarkVariant?: 'P' | 'Q' | 'B';
  /** TrustMark schema (0-3). Defaults to 1 (BCH_5) */
  trustmarkSchema?: 0 | 1 | 2 | 3;
  /** TrustMark instance number for multiple soft bindings */
  trustmarkInstance?: number;
  /** Watermark encoding strength (0-1) */
  watermarkStrength?: number;
}

export interface SigningResult {
  /** The signed manifest bytes */
  manifestBytes: Buffer;
  /** The signed asset (if output was a buffer) */
  signedAsset?: Buffer;
  /** Hash of the asset (SHA-256) */
  assetHash: string;
}

export class C2paSigner {
  private signer: LocalSigner;
  private config: SignerConfig;
  private certificate: Buffer;
  private privateKey: Buffer;
  private certificatePath?: string;
  private privateKeyPath?: string;
  private ingredientCounter: number = 0;

  /**
   * Creates a new C2PA signer instance
   * @param config Signer configuration with certificate and key paths
   * 
   * Key Loading Priority (highest to lowest):
   * 1. Vault (vaultKeyId + vaultManager) - Production recommended
   * 2. Encrypted file (encryptedKeyPath) - Production acceptable
   * 3. Plaintext file (privateKeyPath) - Development only
   * 4. Direct PEM (privateKeyPem) - For pre-decrypted keys
   * 
   * @conformance O.2
   */
  static async create(config: SignerConfig): Promise<C2paSigner> {
    let certificate: Buffer;
    let privateKey: Buffer;

    // Priority 1: Load from Vault (Level 1+ compliant)
    if (config.vaultKeyId && config.vaultManager) {
      const { VaultC2PAKeyStorage } = await import('./security/vault-storage.js');
      const vaultStorage = new VaultC2PAKeyStorage(config.vaultManager);
      
      const privateKeyPem = await vaultStorage.getPrivateKey(config.vaultKeyId);
      const certPem = await vaultStorage.getCertificate(config.vaultKeyId);
      
      privateKey = Buffer.from(privateKeyPem, 'utf8');
      certificate = Buffer.from(certPem, 'utf8');
      
      console.log('✅ Loaded C2PA keys from Vault (Level 1 compliant)');
    }
    // Priority 2: Load from encrypted file (Level 1 compliant)
    else if (config.encryptedKeyPath) {
      const { loadEncryptedKey, decryptKey } = await import('./security/key-storage.js');
      
      const password = process.env.C2PA_KEY_PASSWORD;
      if (!password) {
        throw new Error('C2PA_KEY_PASSWORD environment variable required for encrypted keys');
      }
      
      const encryptedData = await loadEncryptedKey(config.encryptedKeyPath);
      const privateKeyPem = await decryptKey(encryptedData, password);
      
      privateKey = Buffer.from(privateKeyPem, 'utf8');
      certificate = await resolvePemInput({
        direct: config.certificatePem,
        filePath: config.certificatePath,
        fallbackPath: DEFAULT_CERT_PATH,
      });
      
      console.log('✅ Loaded C2PA key from encrypted file (Level 1 compliant)');
    }
    // Priority 3: Plaintext files (only allowed if explicitly enabled for dev/test)
    // C2PA conformance requires encrypted keys at all times (O.2 requirement)
    else if (config.privateKeyPath || config.certificatePath) {
      if (!config.allowPlaintextKeys) {
        throw new Error(
          'Plaintext key files not allowed. C2PA Level 1 requires encrypted keys. ' +
          'Use encryptedKeyPath with C2PA_KEY_PASSWORD or Vault (vaultKeyId + vaultManager). ' +
          'For development/testing only, set allowPlaintextKeys: true'
        );
      }
      
      console.warn('⚠️  WARNING: Using plaintext keys (NOT Level 1 compliant - development/testing only)');
      privateKey = await resolvePemInput({
        direct: config.privateKeyPem,
        filePath: config.privateKeyPath,
        fallbackPath: DEFAULT_PRIVATE_KEY_PATH,
      });
      certificate = await resolvePemInput({
        direct: config.certificatePem,
        filePath: config.certificatePath,
        fallbackPath: DEFAULT_CERT_PATH,
      });
      
      console.log('✅ Loaded plaintext keys (development mode)');
    }
    // Priority 4: Direct PEM (for pre-decrypted keys from Vault/encrypted file)
    else if (config.privateKeyPem && config.certificatePem) {
      certificate = Buffer.isBuffer(config.certificatePem) 
        ? config.certificatePem 
        : Buffer.from(config.certificatePem, 'utf8');
      privateKey = Buffer.isBuffer(config.privateKeyPem) 
        ? config.privateKeyPem 
        : Buffer.from(config.privateKeyPem, 'utf8');
      
      console.log('✅ Using pre-decrypted keys (from Vault or encrypted file)');
    }
    // No compliant key source provided
    else {
      throw new Error(
        'No C2PA Level 1 compliant key source provided. Required options:\n' +
        '1. vaultKeyId + vaultManager (HashiCorp Vault - recommended)\n' +
        '2. encryptedKeyPath + C2PA_KEY_PASSWORD environment variable\n' +
        '3. privateKeyPem + certificatePem (for pre-decrypted keys)\n\n' +
        'C2PA Level 1 requirement O.2: Keys must be encrypted at rest'
      );
    }
    
    const signer = LocalSigner.newSigner(
      certificate,
      privateKey,
      config.algorithm ?? DEFAULT_SIGNING_ALG,
      config.tsaUrl
    );

    return new C2paSigner(signer, config, certificate, privateKey);
  }

  private constructor(
    signer: LocalSigner,
    config: SignerConfig,
    certificate: Buffer,
    privateKey: Buffer
  ) {
    this.signer = signer;
    this.config = config;
    this.certificate = certificate;
    this.privateKey = privateKey;
    this.certificatePath = config.certificatePath;
    this.privateKeyPath = config.privateKeyPath;
  }

  getLocalSigner(): LocalSigner {
    return this.signer;
  }

  /**
   * Creates a manifest builder with default OpenVerifiable assertions
   * Implements Story 5.1: Manifest Builder Service
   */
  createManifestBuilder(options: ManifestBuilderOptions = {}): Builder {
    // Use engine name from config or environment if claimGenerator not provided
    const defaultEngineName = this.getEngineName();
    const claimGenerator =
      options.claimGenerator || `${defaultEngineName}/1.0`;
    const manifestDefinition: Manifest = {
      claim_generator: claimGenerator,
      claim_generator_info: [
        {
          name: claimGenerator,
          version: '1.0.0',
        },
      ],
      title: options.title || 'OpenVerifiable Manifest',
      format: options.format || 'image/jpeg',
      instance_id: options.instanceId || this.generateInstanceId(),
      vendor: options.vendor || 'openverifiable',
      assertions: [
        // Don't include actions assertion here - it will be added after ingredients
        // to ensure ingredient parameters are included
        // Custom assertions will be added via addAssertion after builder creation
      ],
      resources: { resources: {} },
    };

    const builder = Builder.withJson(manifestDefinition);

    // INVARIANT: CBOR assertions must be plain objects (maps), never strings/Buffers/arrays
    function assertCborMap(label: string, value: unknown): void {
      if (!value || typeof value !== 'object' || Array.isArray(value) || Buffer.isBuffer(value) || value instanceof Uint8Array) {
        const typeStr = value == null ? 'null/undefined' : 
                       Array.isArray(value) ? 'array' :
                       Buffer.isBuffer(value) ? 'Buffer' :
                       value instanceof Uint8Array ? 'Uint8Array' :
                       typeof value === 'string' ? 'string' :
                       Object.prototype.toString.call(value);
        throw new Error(
          `[${label}] must be a plain object (CBOR map root). Got: ${typeStr}. ` +
          `Value preview: ${JSON.stringify(value).substring(0, 200)}`
        );
      }
    }

    // Track attempted assertion labels for diagnostics
    const attemptedLabels: string[] = [];

    // Add custom assertions
    if (options.assertions) {
      for (const assertion of options.assertions) {
        attemptedLabels.push(assertion.label);
        
        // STRICT INVARIANT CHECK: CBOR assertions must be plain objects
        // Note: cawg.metadata is JSON-LD per spec, not CBOR
        if (assertion.kind === 'Cbor') {
          assertCborMap(assertion.label, assertion.data);
        }
        
        // Prepare assertion data based on kind
        const assertionData = assertion.kind === 'Json' 
          ? JSON.stringify(assertion.data)
          : assertion.data;
        
        builder.addAssertion(assertion.label, assertionData, assertion.kind);
      }
    }
    
    // Store attempted labels for diagnostics (will be used if manifest read fails)
    (builder as any).__attemptedAssertionLabels = attemptedLabels;

    // Note: Actions are added during signAsset() via builder.addAction()
    // The actions assertion is automatically created by c2pa-rs when actions are added
    // We don't add a default action here because actions depend on ingredients and intent
    // which are only known during the signing process

    // Set intent if provided
    // Note: Intent is typically set in the manifest definition, not via setIntent
    // setIntent is for more complex intent structures

    return builder;
  }

  /**
   * Computes SHA-256 hash of an asset
   * Implements Story 5.2: Asset Hash Linking
   */
  computeAssetHash(assetBuffer: Buffer): string {
    return createHash('sha256').update(assetBuffer).digest('hex');
  }

  /**
   * Signs an asset with a C2PA manifest
   * @param inputAsset Source asset (file path or buffer)
   * @param outputAsset Destination asset (file path or buffer)
   * @param manifestOptions Options for building the manifest
   * @returns Signing result with manifest bytes and asset hash
   */
  async signAsset(
    inputAsset: SourceAsset,
    outputAsset: DestinationAsset,
    manifestOptions: ManifestBuilderOptions = {}
  ): Promise<SigningResult> {
    // Determine MIME type
    let mimeType: string | undefined;
    if ('mimeType' in inputAsset && inputAsset.mimeType) {
      mimeType = inputAsset.mimeType;
    } else if (manifestOptions.format) {
      mimeType = manifestOptions.format;
    } else if ('path' in inputAsset) {
      // Try to infer from file extension
      const ext = path.extname(inputAsset.path).toLowerCase();
      if (ext === '.pdf') {
        mimeType = 'application/pdf';
      }
    }

    // Check if this is a PDF - if so, use Python script
    if (mimeType === 'application/pdf') {
      return this.signPdfWithPython(inputAsset, outputAsset, manifestOptions);
    }

    // For non-PDF files, use the standard c2pa-node signing
    // Ensure format is set correctly in manifest options (critical for valid credentials)
    const finalMimeType = mimeType || manifestOptions.format || 'image/jpeg';
    const manifestOptionsWithFormat = {
      ...manifestOptions,
      format: finalMimeType,
    };
    
    // Ensure input asset has mimeType set (required by c2pa-node)
    const inputAssetWithMimeType: SourceAsset = 'buffer' in inputAsset
      ? { buffer: inputAsset.buffer, mimeType: finalMimeType }
      : { path: inputAsset.path, mimeType: finalMimeType };

    // Create manifest builder with correct format
    const builder = this.createManifestBuilder(manifestOptionsWithFormat);

    // Note: format is set in manifestDefinition, updateManifestProperty is for claim_version only
    // builder.updateManifestProperty('format', finalMimeType); // Removed - format is set in JSON

    // Verify format is set correctly (for debugging)
    const manifestDef = builder.getManifestDefinition();
    const actualFormat = (manifestDef as Record<string, unknown>).format;
    if (actualFormat !== finalMimeType) {
      console.warn(`⚠️ Format mismatch: expected ${finalMimeType}, got ${actualFormat || 'undefined'}`);
    }

    // Set intent to Edit if we have ingredients - this lets c2pa-rs automatically
    // create the c2pa.opened action with correct ingredient parameters
    // We'll add ingredients first, then set intent so c2pa-rs can find the parent ingredient

    // Check if input asset has an existing manifest and extract as ingredient
    // This matches the behavior of c2pa-rs which automatically extracts parent ingredients
    // Similar to how c2patool automatically adds the source file as a parent ingredient if it has a manifest
    // Also matches Adobe's behavior: always add the file as an ingredient, even if it has no manifest
    let ingredientAdded = false;
    let ingredientId: string | undefined; // Track the ingredient ID for use in actions assertion
    
    try {
      const reader = await Reader.fromAsset(inputAssetWithMimeType);
      if (reader) {
        const activeManifest = reader.getActive();
        if (activeManifest) {
          // Extract ingredient information from the existing manifest
          const ingredientTitle = activeManifest.title || 'Previous Manifest';
          const ingredientFormat = finalMimeType; // Use MIME type format (e.g., "image/jpeg")
          const instanceId = activeManifest.instance_id;
          
          // Use a simple label for ingredient_map lookup
          // Per c2pa-rs builder_sample.rs: "label" is "used only to map the ingredient to the action"
          // c2pa-rs prioritizes label over instance_id for ingredient_map
          // Use a simple, unique label format that c2pa-rs can match
          const ingredientLabel = `ingredient_${this.ingredientCounter++}`;
          ingredientId = ingredientLabel; // This will be the ID used in actions
          
          // Create ingredient JSON definition matching c2patool format
          // The relationship should be "parentOf" to indicate this is the parent manifest
          // c2pa-node's addIngredient will extract the manifest data from the asset automatically
          const ingredientJson = JSON.stringify({
            title: ingredientTitle,
            format: ingredientFormat, // MIME type format
            relationship: 'parentOf',
            label: ingredientLabel, // Crucial for ingredient_map lookup in c2pa-rs
            ...(instanceId && { instance_id: instanceId }), // Keep for XMP metadata compatibility
          });

          // Add the ingredient to the builder
          // The inputAssetWithMimeType will be used to extract the manifest data automatically
          // c2pa-node will read the manifest store from the asset and include it in the ingredient
          await builder.addIngredient(ingredientJson, inputAssetWithMimeType);
          ingredientAdded = true;
          
          console.log(`✅ Extracted existing manifest as ingredient: ${ingredientTitle}`);
        }
      }
    } catch (error) {
      // If reading fails (e.g., no manifest exists), we still want to add the file as an ingredient
      // This matches Adobe's behavior of showing "No Content Credential" for files without manifests
      const isNoManifestError = error instanceof Error && 
        (error.message.includes('JumbfNotFound') || 
         error.message.includes('No claim found') ||
         error.message.includes('No manifest'));
      
      if (isNoManifestError) {
        // Extract filename from input asset for ingredient title
        let ingredientTitle = 'Source File';
        if ('path' in inputAsset) {
          ingredientTitle = path.basename(inputAsset.path) || 'Source File';
        } else if ('buffer' in inputAsset) {
          // For buffers, use a generic title or try to get from manifest options
          ingredientTitle = manifestOptions.title || 'Source File';
        }
        
        // Use a simple label for ingredient_map lookup
        // Per c2pa-rs builder_sample.rs: "label" is "used only to map the ingredient to the action"
        // c2pa-rs prioritizes label over instance_id for ingredient_map
        // Use a simple, unique label format that c2pa-rs can match
        const ingredientLabel = `ingredient_${this.ingredientCounter++}`;
        ingredientId = ingredientLabel; // This will be the ID used in actions
        
        // Generate instance_id for XMP metadata compatibility
        const ingredientInstanceId = this.generateInstanceId();
        
        // Create ingredient JSON for file without manifest
        // The label field is used by c2pa-rs for ingredient_map lookup (per builder_sample.rs)
        // This will show as "No Content Credential" in viewers like Adobe's
        const ingredientJson = JSON.stringify({
          title: ingredientTitle,
          format: finalMimeType,
          relationship: 'parentOf',
          label: ingredientLabel, // Crucial for ingredient_map lookup in c2pa-rs
          instance_id: ingredientInstanceId, // For XMP metadata compatibility
        });

        // Add the ingredient to the builder even though it has no manifest
        // c2pa-node will handle this correctly, creating an ingredient without manifest data
        await builder.addIngredient(ingredientJson, inputAssetWithMimeType);
        ingredientAdded = true;
        
        // The ingredientId is the label we set above
        // c2pa-rs will use label for ingredient_map lookup (per builder_sample.rs)
        console.log(`✅ Added file as ingredient (no manifest): ${ingredientTitle}, ID: ${ingredientId}`);
      } else {
        // For other errors, log a warning but don't add ingredient
        console.warn(`⚠️ Failed to extract ingredient from existing manifest: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    
    // If no ingredient was added yet (e.g., reader exists but no active manifest), add it now
    if (!ingredientAdded) {
      // Extract filename from input asset for ingredient title
      let ingredientTitle = 'Source File';
      if ('path' in inputAsset) {
        ingredientTitle = path.basename(inputAsset.path) || 'Source File';
      } else if ('buffer' in inputAsset) {
        // For buffers, use a generic title or try to get from manifest options
        ingredientTitle = manifestOptions.title || 'Source File';
      }
      
      // Use a simple label for ingredient_map lookup
      // Per c2pa-rs builder_sample.rs: "label" is "used only to map the ingredient to the action"
      // c2pa-rs prioritizes label over instance_id for ingredient_map
      // Use a simple, unique label format that c2pa-rs can match
      const ingredientLabel = `ingredient_${this.ingredientCounter++}`;
      ingredientId = ingredientLabel; // This will be the ID used in actions
      
      // Generate instance_id for XMP metadata compatibility
      const ingredientInstanceId = this.generateInstanceId();
      
      // Create ingredient JSON for file without manifest
      // The label field is used by c2pa-rs for ingredient_map lookup (per builder_sample.rs)
      const ingredientJson = JSON.stringify({
        title: ingredientTitle,
        format: finalMimeType,
        relationship: 'parentOf',
        label: ingredientLabel, // Crucial for ingredient_map lookup in c2pa-rs
        instance_id: ingredientInstanceId, // For XMP metadata compatibility
      });

      // Add the ingredient to the builder
      await builder.addIngredient(ingredientJson, inputAssetWithMimeType);
      ingredientAdded = true; // Make sure this is set
      
      // The ingredientId is the label we set above
      // c2pa-rs will use label for ingredient_map lookup (per builder_sample.rs)
      console.log(`✅ Added file as ingredient (no manifest): ${ingredientTitle}, ID: ${ingredientId}`);
    }

    // Prepare TrustMark soft-binding assertion if watermarkId is present
    // Note: Actual watermark encoding into the image should be done separately if needed
    // The soft-binding assertion documents the watermark identifier in the manifest
    let watermarkIdBinary: string | undefined;
    
    if (manifestOptions.watermarkId && 
        (finalMimeType === 'image/jpeg' || finalMimeType === 'image/png')) {
      // Convert watermarkId to binary string if needed
      // If it's already a binary string (contains only 0s and 1s), use it as-is
      // Otherwise, treat it as a string identifier and convert to binary
      const watermarkId = manifestOptions.watermarkId;
      if (/^[01]+$/.test(watermarkId)) {
        // Already a binary string
        watermarkIdBinary = watermarkId;
      } else {
        // Convert string to binary representation
        watermarkIdBinary = Array.from(watermarkId)
          .map(char => char.charCodeAt(0).toString(2).padStart(8, '0'))
          .join('');
      }
    }

    // Set intent to Edit if we have parent ingredients - this lets c2pa-rs automatically
    // create the c2pa.opened action with correct ingredient parameters
    // c2pa-rs will automatically find parent ingredients (relationship: 'parentOf') and add them to opened action
    // IMPORTANT: Intent must be set AFTER ingredients are added, but BEFORE signing
    // c2pa-rs requires a ParentOf ingredient for Edit intent, which we always add
    // Format: "edit" (string), not { edit: {} } (object)
    if (ingredientAdded) {
      const editIntent = 'edit' as const;
      builder.setIntent(editIntent); // BuilderIntent type expects string "edit" for Edit intent
      console.log(`✅ Set intent to Edit - c2pa-rs will automatically create c2pa.opened action with parent ingredient`);
    } else {
      // If no ingredients, manually add opened action
      builder.addAction(JSON.stringify({
        action: 'c2pa.opened',
      }));
    }
    
    // Add TrustMark soft-binding assertion if watermarkId is present
    // Try to use addTrustmarkSoftBinding if available, otherwise create manually
    let softBindingAdded = false;
    if (watermarkIdBinary && (finalMimeType === 'image/jpeg' || finalMimeType === 'image/png')) {
      try {
        const variant = (manifestOptions.trustmarkVariant as 'P' | 'Q' | 'B') || 'P';
        const schema = (manifestOptions.trustmarkSchema as 0 | 1 | 2 | 3) || 1; // Default to BCH_5
        const instance = manifestOptions.trustmarkInstance || 0;

        // Try to use addTrustmarkSoftBinding if available (dynamic import check)
        try {
          const trustmarkModule = await import('@contentauth/c2pa-node') as Record<string, unknown> & { addTrustmarkSoftBinding?: (builder: unknown, options: unknown) => void };
          if (typeof trustmarkModule.addTrustmarkSoftBinding === 'function') {
            trustmarkModule.addTrustmarkSoftBinding(builder, {
              watermarkId: watermarkIdBinary,
              variant,
              schema,
              instance,
            });
            console.log(`✅ Added TrustMark soft-binding assertion (using library function)`);
            softBindingAdded = true;
          } else {
            throw new Error('Function not available');
          }
        } catch {
          // Fallback to manual construction if function not available
          // Format: "{schema}*{watermark_id}"
          const value = `${schema}*${watermarkIdBinary}`;

          // Algorithm identifier: com.adobe.trustmark.{variant}
          const alg = `com.adobe.trustmark.${variant}`;

          // Determine label based on instance
          const label = instance === 0 ? 'c2pa.soft-binding' : `c2pa.soft-binding__${instance}`;

          // Create soft binding assertion structure
          const softBinding = {
            alg,
            blocks: [
              {
                scope: {},
                value,
          },
        ],
      };

          // Add assertion with CBOR encoding (soft bindings use CBOR)
          builder.addAssertion(label, softBinding, 'Cbor');
          console.log(`✅ Added TrustMark soft-binding assertion (manual construction)`);
          softBindingAdded = true;
        }
      } catch (error) {
        console.warn(`⚠️ Failed to add TrustMark soft-binding assertion: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    // Add c2pa.watermarked action by default for all uploads
    // This indicates that an invisible watermark has been applied to improve the Content Credential's durability
    // Note: We don't need to manually add c2pa.opened - c2pa-rs does it automatically with Edit intent
    // Include description to match Adobe's disclosure: "Applied an invisible watermark to improve this Content Credential's durability"
    // IMPORTANT: Always add the watermarked action for all signed assets (default behavior)
    const watermarkedAction = {
      action: 'c2pa.watermarked',
      description: 'Applied an invisible watermark to improve this Content Credential\'s durability',
    };
    builder.addAction(JSON.stringify(watermarkedAction));
    console.log(`✅ Added c2pa.watermarked action (default for all uploads)`);

    // Compute asset hash for hard binding (Story 5.2)
    // Note: We compute this for our own reference, but c2pa-node will compute
    // the actual hash during signing with proper exclusions for the hash.data assertion
    let assetHash: string;
    if ('buffer' in inputAsset) {
      assetHash = this.computeAssetHash(inputAsset.buffer);
    } else {
      const fileBuffer = await readFile(inputAsset.path);
      assetHash = this.computeAssetHash(fileBuffer);
    }

    // Don't manually add c2pa.hash.data assertion - c2pa-node will compute and add it
    // automatically during signing with the correct hash (including exclusions).
    // Manually adding it causes hash mismatches because we can't compute the correct
    // exclusions before signing.

    // Sign the asset (c2pa-node requires mimeType to be set on input asset)
    let manifestBytes: Buffer;
    try {
      manifestBytes = builder.sign(this.signer, inputAssetWithMimeType, outputAsset);
    } catch (error) {
      // Check if error is related to TSA/HTTP resolver
      const errorMessage = error instanceof Error ? error.message : String(error);
      if (errorMessage.includes('http resolver') || errorMessage.includes('underlying http')) {
        const tsaUrl = this.config.tsaUrl;
        if (tsaUrl) {
          const enhancedError = new Error(
            `TSA connection failed: Unable to reach timestamp service at ${tsaUrl}.\n` +
            `This is likely a network connectivity issue. Possible causes:\n` +
            `  - Firewall blocking outbound HTTPS connections\n` +
            `  - Network/proxy configuration issues\n` +
            `  - DNS resolution problems\n` +
            `  - TSA service temporarily unavailable\n\n` +
            `To sign without timestamp (no TSA), set OVE_C2PA_TSA_URL="" in your environment.\n` +
            `Original error: ${errorMessage}`
          );
          enhancedError.stack = error instanceof Error ? error.stack : undefined;
          throw enhancedError;
        }
      }
      throw error;
    }

    // Extract signed asset if output was a buffer
    let signedAsset: Buffer | undefined;
    if ('buffer' in outputAsset && outputAsset.buffer) {
      signedAsset = outputAsset.buffer;
    }

    return {
      manifestBytes,
      signedAsset,
      assetHash,
    };
  }

  /**
   * Signs an asset from a file path
   * Convenience method for file-based signing
   */
  async signFile(
    inputPath: string,
    outputPath: string,
    manifestOptions: ManifestBuilderOptions = {}
  ): Promise<SigningResult> {
    return this.signAsset(
      { path: inputPath },
      { path: outputPath },
      manifestOptions
    );
  }

  /**
   * Signs an asset from a buffer
   * Convenience method for buffer-based signing
   */
  async signBuffer(
    inputBuffer: Buffer,
    mimeType: string,
    manifestOptions: ManifestBuilderOptions = {}
  ): Promise<SigningResult> {
    const outputBuffer: DestinationAsset = { buffer: null };
    
    const result = await this.signAsset(
      { buffer: inputBuffer, mimeType },
      outputBuffer,
      manifestOptions
    );

    if (!outputBuffer.buffer) {
      throw new Error('Failed to generate signed asset buffer');
    }

    result.signedAsset = outputBuffer.buffer;
    return result;
  }

  /**
   * Gets the signing algorithm
   */
  getAlgorithm(): SigningAlg {
    return this.signer.alg();
  }

  /**
   * Gets the certificates used for signing
   */
  getCertificates(): Buffer[] {
    return this.signer.certs();
  }

  /**
   * Generates a unique instance ID
   */
  private generateInstanceId(): string {
    return `ove-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
  }

  /**
   * Gets the engine name from config file or environment variable
   * Defaults to "Open Verifiable Engine" if not configured
   */
  private getEngineName(): string {
    // First check environment variable
    if (process.env.OVE_ENGINE_NAME) {
      return process.env.OVE_ENGINE_NAME;
    }

    // Try to read from .ove-config.json at engine root
    try {
      const { join } = path;
      
      // Try to find engine root (go up from packages/ove-c2pa)
      // PACKAGE_ROOT is packages/ove-c2pa, so engine root is 2 levels up
      const possibleEngineRoots = [
        process.env.OVE_ENGINE_ROOT,
        join(PACKAGE_ROOT, '../..'), // From packages/ove-c2pa to engine root
        process.cwd(), // Current working directory might be engine root
      ].filter(Boolean) as string[];

      for (const engineRoot of possibleEngineRoots) {
        const configPath = join(engineRoot, '.ove-config.json');
        if (existsSync(configPath)) {
          const configContent = readFileSync(configPath, 'utf-8');
          const config = JSON.parse(configContent);
          if (config.engineName) {
            return config.engineName;
          }
        }
      }
    } catch (error) {
      // If config file read fails, fall through to default
    }

    // Default fallback
    return 'Open Verifiable Engine';
  }

  /**
   * Signs a PDF file using the Python c2pie script
   * This method handles PDF files which cannot be signed by c2pa-node
   */
  private async signPdfWithPython(
    inputAsset: SourceAsset,
    outputAsset: DestinationAsset,
    manifestOptions: ManifestBuilderOptions
  ): Promise<SigningResult> {
    // Resolve Python path (auto-detect venv)
    const pythonPath = resolvePythonPath(this.config.pythonPath);
    await this.checkPythonAvailable(pythonPath);

    // Create temporary directory for working files
    const tempDir = await mkdtemp(path.join(tmpdir(), 'ove-c2pa-pdf-'));
    
    try {
      // Prepare file paths
      const inputPdfPath = path.join(tempDir, 'input.pdf');
      const outputPdfPath = path.join(tempDir, 'output.pdf');
      const keyPath = path.join(tempDir, 'private_key.pk8.pem');
      const certPath = path.join(tempDir, 'certificate.pem');
      const manifestJsonPath = path.join(tempDir, 'manifest.json');

      // Write input PDF
      if ('buffer' in inputAsset) {
        await writeFile(inputPdfPath, inputAsset.buffer);
      } else {
        // Copy file if it's a file path
        const inputBuffer = await readFile(inputAsset.path);
        await writeFile(inputPdfPath, inputBuffer);
      }

      // Write key and certificate to temp files
      await writeFile(keyPath, this.privateKey);
      await writeFile(certPath, this.certificate);

      // Compute asset hash
      const inputBuffer = await readFile(inputPdfPath);
      const assetHash = this.computeAssetHash(inputBuffer);

      // Get engine name from config or environment, defaulting to "Open Verifiable Engine"
      const engineName = this.getEngineName();
      
      // Extract original filename from input asset for ingredient title
      let originalFilename = 'input.pdf'; // Default fallback
      if ('path' in inputAsset && inputAsset.path) {
        originalFilename = path.basename(inputAsset.path);
      } else if (manifestOptions.title) {
        // Use title as fallback if no path available
        originalFilename = manifestOptions.title;
      }
      
      // Prepare manifest options for Python script
      const manifestData = {
        title: manifestOptions.title || 'OpenVerifiable Manifest',
        claimGenerator: manifestOptions.claimGenerator || `${engineName}/1.0`,
        vendor: manifestOptions.vendor || 'openverifiable',
        instanceId: manifestOptions.instanceId || this.generateInstanceId(),
        format: 'application/pdf',
        copyrightYear: new Date().getFullYear().toString(),
        // Pass original filename for ingredient title
        originalFilename: originalFilename,
        // Include watermark options for TrustMark soft-binding
        watermarkId: manifestOptions.watermarkId,
        hasWatermark: manifestOptions.hasWatermark,
        watermark: manifestOptions.watermark,
        softBinding: manifestOptions.softBinding,
        trustmarkVariant: manifestOptions.trustmarkVariant,
        trustmarkSchema: manifestOptions.trustmarkSchema,
        trustmarkInstance: manifestOptions.trustmarkInstance,
        // Include any custom assertions that can be serialized
        ...(manifestOptions.assertions ? { customAssertions: manifestOptions.assertions } : {}),
      };

      // Write manifest JSON
      await writeFile(manifestJsonPath, JSON.stringify(manifestData, null, 2));

      // Execute Python script
      await this.executePythonScript(
        pythonPath,
        inputPdfPath,
        outputPdfPath,
        keyPath,
        certPath,
        manifestJsonPath,
        this.config.tsaUrl
      );

      // Read signed PDF
      const signedPdfBuffer = await readFile(outputPdfPath);

      // Handle output
      if ('buffer' in outputAsset) {
        outputAsset.buffer = signedPdfBuffer;
      } else {
        // Write to output path
        await writeFile(outputAsset.path, signedPdfBuffer);
      }

      // For PDFs, we don't have separate manifest bytes from c2pie
      // The manifest is embedded in the PDF
      // Return a minimal manifest bytes representation
      const manifestBytes = Buffer.from(''); // c2pie embeds manifest directly

      return {
        manifestBytes,
        signedAsset: signedPdfBuffer,
        assetHash,
      };
    } finally {
      // Clean up temp directory
      try {
        await rm(tempDir, { recursive: true, force: true });
      } catch (error) {
        // Ignore cleanup errors
      }
    }
  }

  /**
   * Checks if Python is available and c2pie is installed
   */
  private async checkPythonAvailable(pythonPath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const python = spawn(pythonPath, ['--version']);
      let errorOutput = '';

      python.stderr?.on('data', (data) => {
        errorOutput += data.toString();
      });

      python.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(
            new Error(
              `Python is not available at "${pythonPath}". ` +
              `Please ensure Python 3 is installed and accessible. ` +
              `Error: ${errorOutput}`
            )
          );
        }
      });

      python.on('error', (error) => {
        reject(
          new Error(
            `Failed to execute Python at "${pythonPath}". ` +
            `Please ensure Python 3 is installed and accessible. ` +
            `Error: ${error.message}`
          )
        );
      });
    });
  }

  /**
   * Executes the Python signing script
   */
  private async executePythonScript(
    pythonPath: string,
    inputPath: string,
    outputPath: string,
    keyPath: string,
    certPath: string,
    manifestJsonPath: string,
    tsaUrl?: string
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const args = [
        PYTHON_SCRIPT_PATH,
        '--input', inputPath,
        '--output', outputPath,
        '--key', keyPath,
        '--cert', certPath,
        '--manifest', manifestJsonPath,
      ];
      
      // Add TSA URL if provided
      if (tsaUrl) {
        args.push('--tsa-url', tsaUrl);
      }
      
      // Add c2pie directory to PYTHONPATH so Python can import it
      const currentDir = path.dirname(fileURLToPath(import.meta.url));
      const c2piePath = path.resolve(currentDir, '../../../../open-verifiable-c2pie');
      const existingPythonPath = process.env.PYTHONPATH || '';
      const pythonPathEnv = existingPythonPath 
        ? `${c2piePath}:${existingPythonPath}`
        : c2piePath;

      const python = spawn(
        pythonPath,
        args,
        {
          stdio: ['ignore', 'pipe', 'pipe'],
          // Pass TSA URL via environment variable as well (for backward compatibility)
          env: {
            ...process.env,
            PYTHONPATH: pythonPathEnv,
            ...(tsaUrl && { OVE_C2PA_TSA_URL: tsaUrl }),
          },
        }
      );

      let stdout = '';
      let stderr = '';

      python.stdout?.on('data', (data) => {
        const output = data.toString();
        stdout += output;
        // Log stdout in real-time for debugging
        console.log(`[Python stdout] ${output.trim()}`);
      });

      python.stderr?.on('data', (data) => {
        const output = data.toString();
        stderr += output;
        // Log stderr in real-time for debugging (this includes our ingredient logging)
        console.error(`[Python stderr] ${output.trim()}`);
      });

      python.on('close', (code) => {
        if (code === 0) {
          // Log any remaining output on success
          if (stdout.trim()) {
            console.log(`[Python] Final stdout: ${stdout.trim()}`);
          }
          if (stderr.trim()) {
            console.error(`[Python] Final stderr: ${stderr.trim()}`);
          }
          resolve();
        } else {
          // Check if c2pie is missing
          if (stderr.includes('c2pie is not installed') || stderr.includes('No module named \'c2pie\'')) {
            reject(
              new Error(
                'c2pie Python library is not installed. ' +
                'Please install it with: pip install c2pie. ' +
                'This should have been detected at startup - check server logs for PDF signing availability.'
              )
            );
          } else {
            reject(
              new Error(
                `PDF signing failed with exit code ${code}. ` +
                `Error: ${stderr || stdout}`
              )
            );
          }
        }
      });

      python.on('error', (error) => {
        reject(
          new Error(
            `Failed to execute Python script: ${error.message}`
          )
        );
      });
    });
  }
}

interface PemResolutionInput {
  direct?: Buffer | string;
  filePath?: string;
  fallbackPath: string;
}

async function resolvePemInput({
  direct,
  filePath,
  fallbackPath,
}: PemResolutionInput): Promise<Buffer> {
  if (Buffer.isBuffer(direct)) {
    return direct;
  }
  if (typeof direct === 'string') {
    return Buffer.from(direct, 'utf-8');
  }
  const targetPath = filePath ?? fallbackPath;
  return readFile(targetPath);
}

