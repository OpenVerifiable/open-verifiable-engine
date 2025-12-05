// Export schemas (Zod-based) - exclude RiskFlag to avoid conflict with generated types
export {
  TrustRecordSchema,
  PoUCredentialSchema,
  EntitySchema,
  RiskFlagsSchema,
  DIDCommMessageSchema,
  IngestRequestMessageSchema,
  IngestResponseMessageSchema,
  VerifyRequestMessageSchema,
  VerifyResponseMessageSchema,
  RegisterPeerRequestSchema,
  RegisterPeerResponseSchema,
  RelationshipInitRequestSchema,
  RelationshipInitResponseSchema,
  RelationshipStatusSchema,
  PresignRequestMessageSchema,
  PresignResponseMessageSchema,
  ContentListRequestMessageSchema,
  ContentListResponseMessageSchema,
} from './schemas.js';

// Export types separately (TypeScript-only, stripped at runtime)
export type {
  TrustRecord,
  PoUCredential,
  Entity,
  RiskFlags,
  DIDCommMessage,
  IngestRequestMessage,
  IngestResponseMessage,
  VerifyRequestMessage,
  VerifyResponseMessage,
  RegisterPeerRequest,
  RegisterPeerResponse,
  RelationshipInitRequest,
  RelationshipInitResponse,
  RelationshipStatus,
  PresignRequestMessage,
  PresignResponseMessage,
  ContentListRequestMessage,
  ContentListResponseMessage,
} from './schemas.js';
// Note: RiskFlag from schemas.js is excluded - use the generated RiskFlag type instead

export * from './schema-registry.js';

// Export generated types and validators (JSON schema-based)
export * from './generated/types.js';
export * from './generated/validation.js';


