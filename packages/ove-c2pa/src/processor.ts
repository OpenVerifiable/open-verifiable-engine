import { Reader } from '@contentauth/c2pa-node';
import type {
  DestinationAsset,
  DestinationBufferAsset,
  SourceAsset,
  SourceBufferAsset,
} from '@contentauth/c2pa-node';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { ManifestBuilderFactory, type ManifestBuilderInput } from './builder.js';
import { C2paSigner, type SignerConfig } from './signer.js';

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

    const signerInstance =
      options.signer ??
      (await C2paSigner.create(options.signerConfig ?? {}));

    const destination =
      options.output ?? ({ buffer: null } as DestinationBufferAsset);

    // Prepare manifest options with asset hash
    const manifestOptions = prepareManifestOptions(
      options.manifestOptions,
      assetHashBase64,
    );

    // Use C2paSigner.signAsset() instead of builder.sign() directly
    // This ensures PDF files are routed to the Python script via signPdfWithPython()
    // Note: C2paSigner.signAsset() will handle ingredient extension internally if needed
    const result = await signerInstance.signAsset(
      sourceAsset,
      destination,
      {
        ...manifestOptions,
        format: manifestOptions.format || ('mimeType' in sourceAsset ? sourceAsset.mimeType : undefined),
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

  const pouAssertion = options.originVaultProofOfUpload
    ? {
        ...options.originVaultProofOfUpload,
        hashValue:
          options.originVaultProofOfUpload.hashValue ?? assetHashBase64,
        hashPropertyId:
          options.originVaultProofOfUpload.hashPropertyId ?? 'sha256',
      }
    : undefined;

  return {
    ...options,
    identityAssertion,
    originVaultProofOfUpload: pouAssertion,
  };
}
