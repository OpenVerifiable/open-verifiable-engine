import { Reader } from '@contentauth/c2pa-node';
import type {
  DestinationAsset,
  DestinationBufferAsset,
  SourceAsset,
  SourceBufferAsset,
} from '@contentauth/c2pa-node';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { 
  ManifestBuilderFactory, 
  type ManifestBuilderInput,
  buildIdentityAssertion,
  buildMetadataAssertion,
  buildProofOfUploadAssertion,
  buildTrainingMiningAssertion,
  buildCreativeWorkAssertion,
} from './builder.js';
import { C2paSigner, type SignerConfig } from './signer.js';

/**
 * Detect signing algorithm from certificate file
 * @param certPath - Path to certificate file
 * @returns 'ps256' for RSA, 'es256' for ECDSA
 */
async function detectAlgorithm(certPath: string): Promise<'es256' | 'ps256'> {
  const { spawn } = await import('node:child_process');
  return new Promise((resolve) => {
    if (!existsSync(certPath)) {
      resolve('es256'); // Default to ES256
      return;
    }
    const proc = spawn('openssl', ['x509', '-in', certPath, '-noout', '-text']);
    let stdout = '';
    let stderr = '';
    proc.stdout?.on('data', (data) => { stdout += data.toString(); });
    proc.stderr?.on('data', (data) => { stderr += data.toString(); });
    proc.on('close', () => {
      const text = (stdout + stderr).toLowerCase();
      const isRSA = text.includes('rsa') || 
                   text.includes('rsassapss') ||
                   text.includes('rsaencryption');
      resolve(isRSA ? 'ps256' : 'es256');
    });
    proc.on('error', () => resolve('es256'));
  });
}

export interface ProcessAssetOptions {
  asset: SourceAsset;
  output?: DestinationAsset;
  manifestOptions?: ManifestBuilderInput;
  signer?: C2paSigner;
  signerConfig?: SignerConfig;
}

export interface ProcessAssetResult {
  assetHash: string;
  manifestBytes: Buffer;
  signedAsset: Buffer;
}

export class AssetProcessor {
  static async signAsset(
    options: ProcessAssetOptions,
  ): Promise<ProcessAssetResult> {
    const sourceAsset = options.asset;
    const assetHashHex = await computeAssetHash(sourceAsset);
    const assetHashBase64 = Buffer.from(assetHashHex, 'hex').toString('base64');

    // Auto-detect algorithm from certificate if not provided
    let signerConfig = options.signerConfig ?? {};
    if (!signerConfig.algorithm && signerConfig.certificatePath && existsSync(signerConfig.certificatePath)) {
      const detectedAlgorithm = await detectAlgorithm(signerConfig.certificatePath);
      signerConfig = {
        ...signerConfig,
        algorithm: detectedAlgorithm,
      };
    }

    const signerInstance =
      options.signer ??
      (await C2paSigner.create(signerConfig));

    const destination =
      options.output ?? ({ buffer: null } as DestinationBufferAsset);

    // Prepare manifest options with asset hash
    const manifestOptions = prepareManifestOptions(
      options.manifestOptions,
      assetHashBase64,
    );

    // Use ManifestBuilderFactory to create a builder with all the custom assertions
    // This ensures metadataAssertion, identityAssertion, etc. are properly added
    const builderFactory = ManifestBuilderFactory.create({
      ...manifestOptions,
      format: manifestOptions.format || ('mimeType' in sourceAsset ? sourceAsset.mimeType : undefined),
    });

    // Extract assertions from the factory builder and determine their encoding type
    // Note: The builder from ManifestBuilderFactory already has assertions properly formatted
    // We need to extract them and pass to the signer, but the signer will recreate the builder
    // So we should just pass the manifestOptions and let the signer use ManifestBuilderFactory
    // Actually, we can't do that because signer uses its own createManifestBuilder
    // So we extract the assertions and pass them as custom assertions
    
    // For now, let's use a simpler approach: pass the manifestOptions directly
    // and let the signer handle it. But the signer doesn't support ManifestBuilderInput...
    // So we need to convert ManifestBuilderInput to the signer's format
    
    // Actually, the best approach is to not use ManifestBuilderFactory here,
    // but instead update the signer to support ManifestBuilderInput fields
    // For now, let's just pass basic options and let the signer create the builder
    // The metadata/identity assertions will need to be added separately
    
    // Extract just the basic options for the signer
    const basicOptions = {
      title: manifestOptions.title,
      format: manifestOptions.format || ('mimeType' in sourceAsset ? sourceAsset.mimeType : undefined),
      claimGenerator: manifestOptions.claimGenerator,
      vendor: manifestOptions.vendor,
      instanceId: manifestOptions.instanceId,
    };
    
    // Build custom assertions directly from manifestOptions (don't extract from builder)
    // This ensures we have the original data structure before any serialization
    const customAssertions: Array<{ label: string; data: unknown; kind: 'Json' | 'Cbor' }> = [];
    
    // Add CreativeWork assertion if present
    if (manifestOptions.creativeWork) {
      const creativeWorkPayload = buildCreativeWorkAssertion(
        manifestOptions.creativeWork,
        manifestOptions.title || 'OpenVerifiable Manifest'
      );
      // c2pa-rs decodes stds.schema-org.CreativeWork as CBOR SchemaDotOrg struct
      // Pass as object for CBOR encoding, not as JSON string
      customAssertions.push({
        label: 'stds.schema-org.CreativeWork',
        data: creativeWorkPayload, // Pass as object for CBOR encoding
        kind: 'Cbor', // c2pa-rs decodes CreativeWork as CBOR SchemaDotOrg struct
      });
    }
    
    // Add identity assertion if present
    // TEMPORARY: Identity assertions require proper hashlink references with correct hashes
    // CAWG spec requires referenced_assertions to have correct hash values for each assertion
    // Until we can compute these hashes correctly, skip identity assertions to avoid manifest decode failures
    // TODO: Implement proper IdentityAssertionBuilder API with hashlink computation
    // See: https://cawg.io/identity/1.2/ and CAWG_IDENTITY_INVESTIGATION.md
    if (manifestOptions.identityAssertion) {
      console.warn('⚠️  Identity assertions are temporarily disabled. They require proper hashlink references with correct assertion hashes.');
      console.warn('    See CAWG_IDENTITY_INVESTIGATION.md for implementation details.');
      // Skip identity assertion for now - it causes manifest decode failures
      // when referenced_assertions don't have correct hashes
    }
    
    // Add metadata assertion if present
    if (manifestOptions.metadataAssertion) {
      // buildMetadataAssertion() already returns a proper map (object)
      const metadataPayload = buildMetadataAssertion(manifestOptions.metadataAssertion);
      
      // GUARDRAIL: Final check that it's an object, not an array
      if (Array.isArray(metadataPayload) || metadataPayload == null || typeof metadataPayload !== 'object') {
        throw new Error(
          `CBOR assertion payload must be an object/map. Got: ${Array.isArray(metadataPayload) ? 'array' : typeof metadataPayload}. ` +
          `Value: ${JSON.stringify(metadataPayload).substring(0, 200)}`
        );
      }
      
      // CRITICAL: Ensure it's a completely plain object (no prototype chains, getters, etc.)
      // This ensures proper CBOR encoding through the Neon boundary
      // Use JSON round-trip to create a plain object
      const plainPayload = JSON.parse(JSON.stringify(metadataPayload));
      
      // INVARIANT: Must be a plain object at root (will be checked again in signer.ts)
      // CAWG Metadata Assertion: c2pa-rs expects CBOR-encoded Metadata struct
      // Even though CAWG spec says JSON-LD, c2pa-rs decodes it as CBOR with Metadata struct
      // The Metadata struct expects: { "@context": HashMap<String, String>, ...flattened fields }
      // We pass as CBOR but ensure structure matches Metadata struct expectations
      customAssertions.push({
        label: 'cawg.metadata',
        data: plainPayload, // Pass as object for CBOR encoding - c2pa-rs will decode as Metadata struct
        kind: 'Cbor', // c2pa-rs decodes cawg.metadata as CBOR Metadata struct
      });
    }
    
    // Add proof of upload assertion if present
    if (manifestOptions.openVerifiableProofOfUpload) {
      const pouPayload = buildProofOfUploadAssertion(manifestOptions.openVerifiableProofOfUpload);
      customAssertions.push({
        label: 'org.openverifiable.assertion',
        data: JSON.stringify(pouPayload),
        kind: 'Json',
      });
    }
    
    // Add training mining assertion if present
    if (manifestOptions.trainingMining) {
      const trainingMiningPayload = buildTrainingMiningAssertion(manifestOptions.trainingMining);
      customAssertions.push({
        label: 'cawg.training-mining',
        data: JSON.stringify(trainingMiningPayload),
        kind: 'Json',
      });
    }

    // Use C2paSigner.signAsset() with assertions from ManifestBuilderFactory
    // This ensures PDF files are routed to the Python script via signPdfWithPython()
    // Note: C2paSigner.signAsset() will handle ingredient extension internally if needed
    const result = await signerInstance.signAsset(
      sourceAsset,
      destination,
      {
        title: manifestOptions.title,
        format: manifestOptions.format || ('mimeType' in sourceAsset ? sourceAsset.mimeType : undefined),
        claimGenerator: manifestOptions.claimGenerator,
        vendor: manifestOptions.vendor,
        instanceId: manifestOptions.instanceId,
        assertions: customAssertions,
        // Pass watermark/TrustMark options to signer
        watermarkId: manifestOptions.watermarkId,
        hasWatermark: manifestOptions.hasWatermark,
        trustmarkVariant: manifestOptions.trustmarkVariant,
        trustmarkSchema: manifestOptions.trustmarkSchema,
        trustmarkInstance: manifestOptions.trustmarkInstance,
        watermarkStrength: manifestOptions.watermarkStrength,
        trustReport: manifestOptions.trustReport,
        trustReportAssertionLabel: manifestOptions.trustReportAssertionLabel,
      }
    );

    // Extract signed asset from result
    const signedAsset = result.signedAsset || 
      ('buffer' in destination && destination.buffer) ||
      await resolveSignedAssetBuffer(destination);

    if (!signedAsset) {
      throw new Error('Failed to get signed asset from signing operation');
    }

    return {
      assetHash: result.assetHash,
      manifestBytes: result.manifestBytes,
      signedAsset,
    };
  }
}

async function computeAssetHash(asset: SourceAsset): Promise<string> {
  const hash = createHash('sha256');

  const buffer =
    'buffer' in asset
      ? asset.buffer
      : await readFile(asset.path);

  hash.update(buffer);
  return hash.digest('hex');
}

async function resolveSignedAssetBuffer(
  destination: DestinationAsset,
): Promise<Buffer> {
  if ('buffer' in destination) {
    if (!destination.buffer) {
      throw new Error('Destination buffer is empty after signing operation.');
    }
    return destination.buffer;
  }

  const fileBuffer = await readFile(destination.path);
  return fileBuffer;
}

function prepareManifestOptions(
  options: ManifestBuilderInput | undefined,
  assetHashBase64: string,
): ManifestBuilderInput {
  if (!options) {
    return {};
  }

  const identityAssertion = options.identityAssertion
    ? {
        ...options.identityAssertion,
        assetHash: assetHashBase64,
        assetAlgorithm: options.identityAssertion.assetAlgorithm ?? 'sha256',
      }
    : undefined;

  return {
    ...options,
    identityAssertion,
  };
}
