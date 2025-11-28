/**
 * AnonCreds Schema: API Key Access Credential
 * 
 * Instead of traditional API keys, issue AnonCreds that prove API access.
 * User presents VP to prove they have valid API access without revealing key.
 */
export const API_KEY_CREDENTIAL_SCHEMA = {
  name: 'OVE-API-Key-Credential',
  version: '1.0',
  attributes: [
    'credentialId',      // Unique credential ID
    'userId',            // For auditing (can be hidden in proofs)
    'tenantId',          // Which namespace
    'scopes',            // JSON array of scopes
    'tier',              // 'free', 'pro', 'enterprise'
    'issuedAt',
    'expiresAt'
  ]
};

/**
 * Privacy-preserving user identity
 */
export const USER_IDENTITY_SCHEMA = {
  name: 'OVE-User-Identity',
  version: '1.0',
  attributes: [
    'userId',
    'verificationLevel',  // anonymous/authenticated/verified
    'tier',              // free/pro/enterprise
    'kycStatus',
    'issuedAt'
  ]
};

/**
 * Privacy-preserving entitlement
 */
export const ENTITLEMENT_SCHEMA = {
  name: 'OVE-Entitlement',
  version: '1.0',
  attributes: [
    'entitlementId',
    'entitlementType',
    'grantedAt',
    'expiresAt'
  ]
};

