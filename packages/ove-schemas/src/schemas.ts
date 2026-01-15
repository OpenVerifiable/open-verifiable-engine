import { z } from 'zod';

// TrustRecord Schema
export const TrustRecordSchema = z.object({
  id: z.string().uuid(),
  assetHash: z.string(),
  entityId: z.string().nullable().optional(),
  metadata: z.record(z.any()).optional(),
  c2paSummary: z.record(z.any()).optional(),
  pouVcId: z.string().optional(),
  encryptedData: z.string().optional()
});

export type TrustRecord = z.infer<typeof TrustRecordSchema>;

// PoUCredential Schema
export const PoUCredentialSchema = z.object({
  '@context': z.array(z.string()),
  id: z.string().optional(), // Optional for backward compatibility, but recommended
  type: z.array(z.string()),
  issuer: z.string(),
  issuanceDate: z.string().datetime(),
  validFrom: z.string().datetime().optional(), // W3C VC 2.0 format
  credentialSubject: z.object({
    id: z.string(),
    assetSha256: z.string(),
    mediaType: z.string(),
    size: z.number(),
    timestamp: z.string().datetime(),
    trustPoints: z.number().optional(),
    evidenceRef: z.string().optional(), // Pointer to encrypted evidence package (PRIV-01)
    riskFlags: z.array(z.string()).optional() // Public risk flag IDs
  }),
  proof: z.record(z.any())
});

export type PoUCredential = z.infer<typeof PoUCredentialSchema>;

// Entity Schema (replacing Vault)
export const EntitySchema = z.object({
  did: z.string(),
  controllerDid: z.string(),
  type: z.enum(['storage', 'persona', 'group'])
});

export type Entity = z.infer<typeof EntitySchema>;

// RiskFlags Schema
// Flags represent evidence, not interpretation
// Interpretation (scoring) belongs in TrustPolicyEngine
export const RiskFlagSchema = z.object({
  flagId: z.string(), // Flag identifier (e.g., "device_unverified" or "did:cheqd:namespace:flag:custom_flag")
  severity: z.enum(['critical', 'warning', 'info', 'pass']), // Default severity suggestion
  category: z.enum(['integrity', 'provenance', 'identity', 'graph']),
  scope: z.enum(['public', 'private']),
  details: z.string().optional(), // Human-readable evidence summary
  // Metadata contains the raw evidence data that triggered this flag
  // Structure varies by flag type (see flag-registry.ts evidenceSchema)
  metadata: z.record(z.any()).optional(),
  // Registry reference: DID/DLR pointer to where this flag is registered
  // Format: "did:cheqd:mainnet:resource:<resource-id>" or "did:cheqd:mainnet:collection:<collection-id>"
  // For OVE flags: points to OVE flag registry
  // For external flags: points to their namespace registry
  // If missing, flag is assumed to be in local OVE registry (Epic 1)
  registryReference: z.string().optional() // DID/DLR resource reference
});

export const RiskFlagsSchema = z.array(RiskFlagSchema);

export type RiskFlag = z.infer<typeof RiskFlagSchema>;
export type RiskFlags = z.infer<typeof RiskFlagsSchema>;

// DIDComm Message Schemas
export const DIDCommMessageSchema = z.object({
  type: z.string(),
  id: z.string(),
  body: z.record(z.any()),
  from: z.string().optional(),
  to: z.string().optional(),
  created_time: z.string().optional(),
  expires_time: z.string().optional(),
});

export type DIDCommMessage = z.infer<typeof DIDCommMessageSchema>;

// Specific message types for OVE operations
export const IngestRequestMessageSchema = z.object({
  type: z.literal('https://openverifiable.org/ingest/1.0/request'),
  id: z.string(),
  body: z.object({
    // Legacy: base64 encoded file data (for small files)
    file: z.string().optional(),
    // New: S3 object key (for large files uploaded via presigned URL)
    objectKey: z.string().optional(),
    filename: z.string(),
    mimeType: z.string(),
    size: z.number(),
    entityId: z.string(),
    // Optional: client-side C2PA hash for verification
    clientC2paHash: z.string().optional(),
  }).refine(
    (data) => data.file || data.objectKey,
    { message: "Either file (base64) or objectKey (S3) must be provided" }
  ),
  from: z.string().optional(),
  to: z.string().optional(),
  created_time: z.string().optional(),
});

export type IngestRequestMessage = z.infer<typeof IngestRequestMessageSchema>;

export const IngestResponseMessageSchema = z.object({
  type: z.literal('https://openverifiable.org/ingest/1.0/response'),
  id: z.string(),
  body: z.object({
    status: z.enum(['success', 'error']),
    hash: z.string().optional(),
    flags: z.array(RiskFlagSchema).optional(),
    trustPoints: z.number().optional(),
    vc: z.record(z.any()).optional(),
    credentialOffer: z.record(z.any()).optional(), // AnonCreds credential offer
    error: z.string().optional(),
    code: z.string().optional(),
  }),
  from: z.string().optional(),
  to: z.string().optional(),
  created_time: z.string().optional(),
});

export type IngestResponseMessage = z.infer<typeof IngestResponseMessageSchema>;

export const VerifyRequestMessageSchema = z.object({
  type: z.literal('https://openverifiable.org/verify/1.0/request'),
  id: z.string(),
  body: z.object({
    hash: z.string().optional(), // Optional: for hash-only lookups
    // Optional: for file upload and analysis via S3
    objectKey: z.string().optional(), // S3 object key (file uploaded via presigned URL)
  }).refine(
    (data) => data.hash || data.objectKey,
    { message: "Either hash or objectKey must be provided" }
  ),
  from: z.string().optional(),
  to: z.string().optional(),
  created_time: z.string().optional(),
});

export type VerifyRequestMessage = z.infer<typeof VerifyRequestMessageSchema>;

export const VerifyResponseMessageSchema = z.object({
  type: z.literal('https://openverifiable.org/verify/1.0/response'),
  id: z.string(),
  body: z.object({
    found: z.boolean(),
    analyzed: z.boolean().optional(), // true if file was analyzed (not previously stored)
    assetHash: z.string(),
    record: z.object({
      assetHash: z.string(),
      entityId: z.string(),
      pouVcId: z.string(),
      c2paPresent: z.boolean(),
      c2paSummary: z.record(z.any()).optional(),
      metadata: z.record(z.any()).optional(),
      flags: z.array(z.any()).optional(),
      encrypted: z.boolean(),
    }).optional(),
    // Analysis results (when file was analyzed, not found in DB)
    c2paPresent: z.boolean().optional(),
    c2paSummary: z.record(z.any()).optional(),
    metadata: z.record(z.any()).optional(),
    flags: z.array(z.any()).optional(),
    trustPoints: z.number().optional(),
    formatSupport: z.record(z.any()).optional(),
    error: z.string().optional(),
  }),
  from: z.string().optional(),
  to: z.string().optional(),
  created_time: z.string().optional(),
});

export type VerifyResponseMessage = z.infer<typeof VerifyResponseMessageSchema>;

// Peer registration messages
export const RegisterPeerRequestSchema = z.object({
  type: z.literal('https://openverifiable.org/peer/1.0/register'),
  id: z.string(),
  body: z.object({
    peerDid: z.string(),
    alias: z.string(),
    publicKey: z.string().optional(),
  }),
  from: z.string().optional(),
  to: z.string().optional(),
  created_time: z.string().optional(),
});

export type RegisterPeerRequest = z.infer<typeof RegisterPeerRequestSchema>;

export const RegisterPeerResponseSchema = z.object({
  type: z.literal('https://openverifiable.org/peer/1.0/response'),
  id: z.string(),
  body: z.object({
    status: z.enum(['success', 'error']),
    message: z.string(),
    serverDid: z.string().optional(),
  }),
  from: z.string().optional(),
  to: z.string().optional(),
  created_time: z.string().optional(),
});

export type RegisterPeerResponse = z.infer<typeof RegisterPeerResponseSchema>;

// Relationship initialization messages
export const RelationshipInitRequestSchema = z.object({
  type: z.literal('https://openverifiable.org/relationship/1.0/init-request'),
  id: z.string(),
  body: z.object({
    requesterDid: z.string(),
    requesterAlias: z.string().optional(),
    requesterPublicKey: z.string().optional(),
    capabilities: z.array(z.string()).optional(), // What the requester can do
    purpose: z.string().optional(), // Why establishing relationship
  }),
  from: z.string().optional(),
  to: z.string().optional(),
  created_time: z.string().optional(),
});

export type RelationshipInitRequest = z.infer<typeof RelationshipInitRequestSchema>;

export const RelationshipInitResponseSchema = z.object({
  type: z.literal('https://openverifiable.org/relationship/1.0/init-response'),
  id: z.string(),
  body: z.object({
    status: z.enum(['accepted', 'rejected']),
    responderDid: z.string(),
    responderAlias: z.string().optional(),
    relationshipId: z.string().optional(), // Unique ID for this relationship
    capabilities: z.array(z.string()).optional(), // What the responder can do
    message: z.string().optional(),
  }),
  from: z.string().optional(),
  to: z.string().optional(),
  created_time: z.string().optional(),
});

export type RelationshipInitResponse = z.infer<typeof RelationshipInitResponseSchema>;

// Relationship status
export const RelationshipStatusSchema = z.object({
  id: z.string().uuid(),
  peerDid: z.string(),
  alias: z.string(),
  status: z.enum(['pending', 'active', 'suspended', 'terminated']),
  capabilities: z.array(z.string()).optional(),
  initiatedAt: z.string().datetime(),
  activatedAt: z.string().datetime().optional(),
  lastMessageAt: z.string().datetime().optional(),
  metadata: z.record(z.any()).optional(),
});

export type RelationshipStatus = z.infer<typeof RelationshipStatusSchema>;

// Presigned URL request/response messages
export const PresignRequestMessageSchema = z.object({
  type: z.literal('https://openverifiable.org/presign/1.0/request'),
  id: z.string(),
  body: z.object({
    fileName: z.string(),
    mimeType: z.string(),
    contentLength: z.number().optional(),
    expiresIn: z.number().optional().default(3600),
  }),
  from: z.string().optional(),
  to: z.string().optional(),
  created_time: z.string().optional(),
});

export type PresignRequestMessage = z.infer<typeof PresignRequestMessageSchema>;

export const PresignResponseMessageSchema = z.object({
  type: z.literal('https://openverifiable.org/presign/1.0/response'),
  id: z.string(),
  body: z.object({
    status: z.enum(['success', 'error']),
    uploadUrl: z.string().optional(),
    objectKey: z.string().optional(),
    expiresIn: z.number().optional(),
    error: z.string().optional(),
    code: z.string().optional(),
  }),
  from: z.string().optional(),
  to: z.string().optional(),
  created_time: z.string().optional(),
});

export type PresignResponseMessage = z.infer<typeof PresignResponseMessageSchema>;

// Content list request/response messages
export const ContentListRequestMessageSchema = z.object({
  type: z.literal('https://openverifiable.org/content/1.0/list-request'),
  id: z.string(),
  body: z.object({
    limit: z.number().min(1).max(100).optional().default(50),
    offset: z.number().min(0).optional().default(0),
  }),
  from: z.string().optional(),
  to: z.string().optional(),
  created_time: z.string().optional(),
});

export type ContentListRequestMessage = z.infer<typeof ContentListRequestMessageSchema>;

export const ContentListResponseMessageSchema = z.object({
  type: z.literal('https://openverifiable.org/content/1.0/list-response'),
  id: z.string(),
  body: z.object({
    status: z.enum(['success', 'error']),
    items: z.array(z.object({
      contentHash: z.string(),
      contentHashMnemonic: z.string().optional(),
      registeredAt: z.string(),
      storageUri: z.string(),
      c2paPresent: z.boolean(),
      mimeType: z.string().optional(),
      dlrId: z.string().optional(),
    })).optional(),
    total: z.number().optional(),
    limit: z.number().optional(),
    offset: z.number().optional(),
    error: z.string().optional(),
    code: z.string().optional(),
  }),
  from: z.string().optional(),
  to: z.string().optional(),
  created_time: z.string().optional(),
});

export type ContentListResponseMessage = z.infer<typeof ContentListResponseMessageSchema>;
