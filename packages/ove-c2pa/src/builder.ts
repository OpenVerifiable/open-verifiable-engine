import { Builder } from '@contentauth/c2pa-node';
import type { Manifest } from '@contentauth/c2pa-types';

export interface CreativeWorkOptions {
  title?: string;
  description?: string;
  creator?: string;
  dateCreated?: string;
  contentUrl?: string;
}

export interface VerifiedIdentityInput {
  type?:
    | 'cawg.social_media'
    | 'cawg.crypto_wallet'
    | 'cawg.document_verification'
    | 'cawg.affiliation'
    | 'cawg.web_site';
  username?: string;
  uri?: string;
  provider?: {
    id: string;
    name: string;
  };
  verifiedAt: string;
  name?: string;
  method?: string;
  address?: string;
}

export interface TrainingMiningInput {
  aiInference?: 'notAllowed' | 'allowed';
  aiGenerativeTraining?: 'notAllowed' | 'allowed';
}

export interface IdentityAssertionInput {
  issuer: string;
  subjectId: string;
  validFrom: string;
  verifiedIdentities: VerifiedIdentityInput[];
  assetHash?: string;
  assetAlgorithm?: string;
  assetUrl?: string;
  signatureType?: string;
  role?:
    | 'cawg.creator'
    | 'cawg.contributor'
    | 'cawg.editor'
    | 'cawg.producer'
    | 'cawg.publisher'
    | 'cawg.sponsor'
    | 'cawg.translator';
}

export interface MetadataAssertionInput {
  context?: string | string[];
  metadata: Record<string, unknown>;
}

export interface OpenVerifiableProofOfUploadInput {
  contentId: string;
  hashPropertyId: string;
  hashValue?: string;
  uploadDate: string;
  uploader?: {
    id: string;
    name?: string;
    propertyId?: string;
    propertyValue?: string;
  };
  contentUrl?: string;
  encodingFormat?: string;
  contentSize?: string;
  name?: string;
  description?: string;
  dateCreated?: string;
  dateModified?: string;
}

export interface ManifestBuilderInput {
  claimGenerator?: string;
  title?: string;
  format?: string;
  instanceId?: string;
  vendor?: string;
  creativeWork?: CreativeWorkOptions;
  trainingMining?: TrainingMiningInput;
  identityAssertion?: IdentityAssertionInput;
  metadataAssertion?: MetadataAssertionInput;
  openVerifiableProofOfUpload?: OpenVerifiableProofOfUploadInput;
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

export class ManifestBuilderFactory {
  static create(options: ManifestBuilderInput = {}): Builder {
    // Use engine name from environment if claimGenerator not provided
    const defaultEngineName = process.env.OVE_ENGINE_NAME || 'Open Verifiable Engine';
    const claimGenerator =
      options.claimGenerator ?? `${defaultEngineName}/1.0`;
    const manifestDefinition: Manifest = {
      vendor: options.vendor ?? 'openverifiable',
      claim_generator: claimGenerator,
      claim_generator_info: [
        { name: claimGenerator, version: '1.0.0' },
      ],
      title: options.title ?? 'OpenVerifiable Manifest',
      format: options.format ?? 'image/jpeg',
      instance_id: options.instanceId ?? `ove-${Date.now()}`,
      assertions: [],
      resources: { resources: {} },
    };

    const builder = Builder.withJson(manifestDefinition);

    const creativeWorkPayload = buildCreativeWorkAssertion(
      options.creativeWork ?? {},
      manifestDefinition.title ?? 'OpenVerifiable Manifest',
    );
    addJsonAssertion(
      builder,
      'stds.schema-org.CreativeWork',
      creativeWorkPayload,
    );

    if (options.trainingMining) {
      const trainingMiningPayload = buildTrainingMiningAssertion(options.trainingMining);
      addJsonAssertion(builder, 'cawg.training-mining', trainingMiningPayload);
    }

    if (options.identityAssertion) {
      const identityPayload = buildIdentityAssertion(options.identityAssertion);
      builder.addAssertion('cawg.identity', identityPayload, 'Cbor');
    }

    if (options.metadataAssertion) {
      const metadataPayload = buildMetadataAssertion(options.metadataAssertion);
      builder.addAssertion('cawg.metadata', metadataPayload, 'Cbor');
    }

    if (options.openVerifiableProofOfUpload) {
      const pouPayload = buildProofOfUploadAssertion(
        options.openVerifiableProofOfUpload,
      );
      addJsonAssertion(
        builder,
        'org.openverifiable.assertion',
        pouPayload,
      );
    }

    return builder;
  }
}

export function buildTrainingMiningAssertion(input: TrainingMiningInput) {
  const entries: Record<string, { use: string }> = {};
  
  if (input.aiInference !== undefined) {
    entries['cawg.ai_inference'] = { use: input.aiInference };
  }
  
  if (input.aiGenerativeTraining !== undefined) {
    entries['cawg.ai_generative_training'] = { use: input.aiGenerativeTraining };
  }
  
  return { entries };
}

function buildCreativeWorkAssertion(
  options: CreativeWorkOptions,
  fallbackTitle: string,
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    name: options.title ?? fallbackTitle,
    description: options.description,
    creator: options.creator
      ? {
          '@type': 'Person',
          name: options.creator,
        }
      : undefined,
    dateCreated:
      options.dateCreated ?? new Date().toISOString(),
    url: options.contentUrl,
  };
}

export function buildIdentityAssertion(input: IdentityAssertionInput) {
  // Build referenced assertions array
  // Always include hash data assertion if assetHash is provided
  const referencedAssertions: Array<{ url: string; hash: string; alg: string }> = [];
  
  if (input.assetHash) {
    referencedAssertions.push({
      url: input.assetUrl || 'self#jumbf=c2pa.assertions/c2pa.hash.data',
      hash: input.assetHash,
      alg: input.assetAlgorithm ?? 'sha256',
    });
  }

  return {
    '@context': [
      'https://www.w3.org/2018/credentials/v1',
      'https://cawg.io/identity/contexts/v1',
    ],
    type: ['VerifiableCredential', 'IdentityClaimsAggregationCredential'],
    issuer: input.issuer,
    validFrom: input.validFrom,
    credentialSubject: {
      id: input.subjectId,
      verifiedIdentities: input.verifiedIdentities,
      c2paAsset: input.assetHash
        ? {
            referenced_assertions: referencedAssertions.length > 0 ? referencedAssertions : undefined,
            sig_type: input.signatureType ?? 'cawg.identity_claims_aggregation',
            role: input.role,
          }
        : undefined,
    },
  };
}

export function buildMetadataAssertion(input: MetadataAssertionInput) {
  // CRITICAL: Ensure the result is always a proper object (map) for CBOR encoding
  // CBOR will encode as a sequence (array) if the object structure is ambiguous
  // We must ensure at least one non-array property exists to guarantee map encoding
  
  const context = input.context ?? ['https://schema.org'];
  
  // Start with a guaranteed map structure - always include @context AND at least one string property
  // This ensures CBOR encodes it as a map, not a sequence
  const result: Record<string, unknown> = {
    '@context': Array.isArray(context) ? context : [context],
    // Always include @type to ensure we have a non-array property
    // This guarantees map encoding even if metadata is empty
    '@type': 'CreativeWork',
  };
  
  // Spread metadata properties into the result object (this may overwrite @type if provided)
  // This ensures we have a proper map structure for CBOR encoding
  if (input.metadata && typeof input.metadata === 'object' && !Array.isArray(input.metadata)) {
    Object.assign(result, input.metadata);
  }
  
  // CRITICAL FIX: Create a new plain object to avoid any prototype issues
  // that might cause CBOR encoding problems
  const plainObject: Record<string, unknown> = {};
  
  // Copy all properties to ensure it's a plain object with no prototype chain
  for (const key in result) {
    if (Object.prototype.hasOwnProperty.call(result, key)) {
      plainObject[key] = result[key];
    }
  }
  
  // Final validation: ensure we have at least one non-array property
  // This is critical - if all properties are arrays, CBOR might encode as sequence
  const hasNonArrayProperty = Object.keys(plainObject).some(key => {
    const value = plainObject[key];
    return !Array.isArray(value) && value !== null && value !== undefined;
  });
  
  if (!hasNonArrayProperty) {
    // Force a string property to ensure map encoding
    plainObject['@type'] = plainObject['@type'] || 'CreativeWork';
  }
  
  // Final validation: ensure result is an object, not an array
  if (Array.isArray(plainObject)) {
    throw new Error('buildMetadataAssertion: Result cannot be an array - must be an object (map)');
  }
  
  return plainObject;
}

export function buildProofOfUploadAssertion(
  input: OpenVerifiableProofOfUploadInput,
) {
  const uploader =
    input.uploader &&
    (input.uploader.propertyId && input.uploader.propertyValue
      ? {
          '@type': 'Person',
          'schema:@id': input.uploader.id,
          'schema:name': input.uploader.name,
          'schema:identifier': {
            'schema:propertyID': input.uploader.propertyId,
            'schema:value': input.uploader.propertyValue,
          },
        }
      : {
          '@type': 'Person',
          'schema:@id': input.uploader.id,
          'schema:name': input.uploader.name,
        });

  return {
    '@context':
      // External schema reference (DIF credential-schemas repository)
      'https://raw.githubusercontent.com/decentralized-identity/credential-schemas/main/community-schemas/OpenVerifiable/draft-schemas/proof-of-upload/context.json',
    credentialSubject: {
      id: input.contentId,
      'schema:identifier': {
        'schema:propertyID': input.hashPropertyId,
        'schema:value': input.hashValue ?? '',
      },
      'schema:uploadDate': input.uploadDate,
      'schema:agent': uploader ?? input.uploader?.id,
      'schema:contentUrl': input.contentUrl,
      'schema:encodingFormat': input.encodingFormat,
      'schema:contentSize': input.contentSize,
      'schema:name': input.name,
      'schema:description': input.description,
      'schema:dateCreated': input.dateCreated,
      'schema:dateModified': input.dateModified,
    },
  };
}

function addJsonAssertion(
  builder: Builder,
  label: string,
  payload: unknown,
) {
  builder.addAssertion(label, JSON.stringify(payload), 'Json');
}

