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
  // We must ensure multiple non-array properties exist to guarantee map encoding
  
  const context = input.context ?? ['https://schema.org'];
  
  // Start with a guaranteed map structure with multiple non-array properties
  // CRITICAL: We need at least 2 non-array properties to guarantee map encoding
  // If we only have @context (array) and @type (string), that's 1 array + 1 string = might encode as sequence
  // So we ensure we have multiple string properties
  const result: Record<string, unknown> = {
    '@context': Array.isArray(context) ? context : [context],
    '@type': 'CreativeWork', // Always include @type as a string property
    // Add a second string property to guarantee map encoding
    // This ensures we have at least 2 non-array properties
    'schema:name': input.metadata && typeof input.metadata === 'object' && !Array.isArray(input.metadata) && 'schema:name' in input.metadata
      ? (input.metadata as Record<string, unknown>)['schema:name']
      : 'Metadata Assertion', // Default name if not provided
  };
  
  // Spread metadata properties into the result object (this may overwrite properties if provided)
  // This ensures we have a proper map structure for CBOR encoding
  if (input.metadata && typeof input.metadata === 'object' && !Array.isArray(input.metadata)) {
    Object.assign(result, input.metadata);
  }
  
  // CRITICAL: Ensure @type exists and is a string (not an array)
  // This guarantees we have at least one non-array property
  if (!result['@type'] || Array.isArray(result['@type'])) {
    result['@type'] = 'CreativeWork';
  }
  
  // CRITICAL: Ensure we have at least 2 non-array properties for map encoding
  // If schema:name was overwritten with an array or removed, add it back
  if (!result['schema:name'] || Array.isArray(result['schema:name'])) {
    result['schema:name'] = 'Metadata Assertion';
  }
  
  // CRITICAL FIX: Create a new plain object to avoid any prototype issues
  // that might cause CBOR encoding problems
  const plainObject: Record<string, unknown> = {};
  
  // Copy all properties in a specific order to ensure it's a plain object
  // Put @context first (array), then @type (string), then other properties
  // This ordering helps ensure map encoding
  if ('@context' in result) {
    plainObject['@context'] = result['@context'];
  }
  if ('@type' in result) {
    plainObject['@type'] = result['@type'];
  }
  
  // Copy remaining properties (but ensure schema:name is preserved)
  for (const key in result) {
    if (key !== '@context' && key !== '@type' && Object.prototype.hasOwnProperty.call(result, key)) {
      plainObject[key] = result[key];
    }
  }
  
  // CRITICAL: Ensure schema:name exists as a string (not array) to guarantee map encoding
  // This must come AFTER copying other properties to ensure it's not overwritten
  if (!plainObject['schema:name'] || Array.isArray(plainObject['schema:name'])) {
    plainObject['schema:name'] = 'Metadata Assertion';
  }
  
  // Final validation: ensure we have at least 2 non-array properties for map encoding
  const nonArrayKeys = Object.keys(plainObject).filter(key => {
    const value = plainObject[key];
    return !Array.isArray(value) && value !== null && value !== undefined;
  });
  
  if (nonArrayKeys.length < 2) {
    // Force multiple string properties to ensure map encoding
    plainObject['@type'] = plainObject['@type'] || 'CreativeWork';
    plainObject['schema:name'] = plainObject['schema:name'] || 'Metadata Assertion';
  }
  
  // Final validation: ensure result is an object, not an array
  if (Array.isArray(plainObject)) {
    throw new Error('buildMetadataAssertion: Result cannot be an array - must be an object (map)');
  }
  
  // GUARDRAIL: Final hard check before returning
  if (plainObject == null || typeof plainObject !== 'object' || Array.isArray(plainObject)) {
    throw new Error(
      `buildMetadataAssertion: Must return an object/map. Got: ${Array.isArray(plainObject) ? 'array' : typeof plainObject}. ` +
      `Value: ${JSON.stringify(plainObject).substring(0, 200)}`
    );
  }
  
  // Debug: log structure if needed
  if (process.env.DEBUG_METADATA) {
    console.log('🔍 Metadata assertion structure:', JSON.stringify(plainObject, null, 2));
    console.log('🔍 Is array?', Array.isArray(plainObject));
    console.log('🔍 Keys:', Object.keys(plainObject));
    console.log('🔍 Non-array keys:', nonArrayKeys);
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

