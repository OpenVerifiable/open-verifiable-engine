import { Builder } from '@contentauth/c2pa-node';
import type { Manifest } from '@contentauth/c2pa-types';

import type {
  TrustReportInput,
  TrustReportAssertionLabel,
} from './trust-report.js';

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
  /** Optional Trust Report for `jpt.report` assertion */
  trustReport?: TrustReportInput;
  trustReportAssertionLabel?: TrustReportAssertionLabel;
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
      // CAWG Metadata Assertion: c2pa-rs expects CBOR-encoded Metadata struct
      // Even though CAWG spec says JSON-LD, c2pa-rs decodes it as CBOR with Metadata struct
      // The Metadata struct expects: { "@context": HashMap<String, String>, ...flattened fields }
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

export function buildCreativeWorkAssertion(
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
  // STRICT VALIDATION: Ensure input is valid
  if (!input || typeof input !== 'object') {
    throw new Error('identityAssertion input must be an object');
  }

  // Build referenced assertions array
  // CAWG identity assertion requires at least one referenced assertion per spec: [1* $hashed-uri-map]
  // If assetHash is not provided, we can't create a valid identity assertion
  // For now, we'll allow empty array but this may cause validation issues
  const referencedAssertions: Array<{ url: string; hash: string; alg: string }> = [];
  
  if (input.assetHash) {
    referencedAssertions.push({
      url: input.assetUrl || 'self#jumbf=c2pa.assertions/c2pa.hash.data',
      hash: input.assetHash,
      alg: input.assetAlgorithm ?? 'sha256',
    });
  }

  // CAWG Identity Assertion Structure (per CAWG spec and c2pa-rs examples):
  // {
  //   "signer_payload": {
  //     "referenced_assertions": [...],  // Required: at least one entry per spec
  //     "sig_type": "...",
  //     "role": [...]  // optional, array of strings
  //   },
  //   "signature": bstr,  // Added by c2pa-rs during signing
  //   "pad1": bstr,       // Added by c2pa-rs
  //   "pad2": bstr        // Optional, added by c2pa-rs
  // }
  //
  // We only provide signer_payload here. The signature and padding are handled by c2pa-rs.
  //
  // NOTE: Since we're emitting as JSON temporarily, the structure should still be valid.
  // If referenced_assertions is empty, c2pa-rs may reject it. Consider requiring assetHash.
  
  // Build signer_payload - MUST be an object (map), never an array
  const signerPayload: Record<string, unknown> = {
    referenced_assertions: referencedAssertions.length > 0 ? referencedAssertions : [],
    sig_type: input.signatureType ?? 'cawg.identity_claims_aggregation',
  };

  // Add role if provided (CAWG spec allows role to be an array of strings)
  if (input.role) {
    signerPayload.role = Array.isArray(input.role) ? input.role : [input.role];
  }

  // Build root map - MUST be an object, never an array
  // Note: signature, pad1, pad2 are added by c2pa-rs during signing
  const result: Record<string, unknown> = {
    signer_payload: signerPayload,
  };

  // FINAL VALIDATION: Ensure result is a map (object), not an array
  if (Array.isArray(result) || result == null || typeof result !== 'object') {
    throw new Error(
      `buildIdentityAssertion: Must return an object/map. Got: ${Array.isArray(result) ? 'array' : typeof result}`
    );
  }

  return result;
}

/**
 * Build metadata assertion payload
 * 
 * CRITICAL: This function MUST return a plain object (map), never an array.
 * The CBOR encoder will encode arrays as sequences, which causes decoding errors.
 * 
 * @param input - Metadata assertion input
 * @returns Plain object (map) with @context as object and metadata properties
 * @throws Error if input is invalid or result would be an array
 */
export function buildMetadataAssertion(input: MetadataAssertionInput) {
  // STRICT VALIDATION: metadata must be an object (map), not an array
  if (!input || !input.metadata || typeof input.metadata !== 'object' || Array.isArray(input.metadata)) {
    throw new Error('metadataAssertion.metadata must be a JSON object (map), not an array');
  }

  // Convert context to object format (c2pa-rs expects HashMap<String, String>)
  // JSON-LD allows @context as array, but C2PA metadata assertions require object format
  // See: c2pa-rs/sdk/src/assertions/metadata.rs:38-39
  const ctx = input.context ?? ['https://schema.org'];
  const contextArr = Array.isArray(ctx) ? ctx : [ctx];
  
  // Convert array to object: ["https://schema.org"] -> { "schema": "https://schema.org" }
  const contextObj: Record<string, string> = {};
  contextArr.forEach((uri, index) => {
    const prefix = index === 0 ? 'schema' : `schema${index}`;
    contextObj[prefix] = typeof uri === 'string' ? uri : String(uri);
  });

  // Build root map - MUST be an object, never an array
  // CRITICAL: Build explicitly to ensure proper structure
  // Don't use spread if input.metadata might have conflicting properties
  const result: Record<string, unknown> = {
    '@context': contextObj,
  };
  
  // Add all properties from input.metadata explicitly
  for (const key in input.metadata) {
    if (Object.prototype.hasOwnProperty.call(input.metadata, key) && key !== '@context') {
      result[key] = input.metadata[key];
    }
  }

  // FINAL VALIDATION: Ensure result is a map (object), not an array
  if (Array.isArray(result) || result == null || typeof result !== 'object') {
    throw new Error(
      `buildMetadataAssertion: Must return an object/map. Got: ${Array.isArray(result) ? 'array' : typeof result}`
    );
  }

  return result;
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

