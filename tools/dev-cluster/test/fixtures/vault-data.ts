/**
 * Mock Vault data for testing
 */

export const mockVaultData = {
  'ove/config/public': {
    LOGTO_DEFAULT_ROLE_ID: 'test-role-id-12345',
    TEST_ISSUER_DID: 'did:test:issuer',
  },
  'ove/config': {
    LOGTO_ENDPOINT: 'http://logto:3001',
    SYSTEM_ADMIN_CUSTOMER_ID: 'test-customer-id',
  },
};

export const mockLogtoResponses = {
  accessToken: {
    access_token: 'test-access-token-12345',
    token_type: 'Bearer',
    expires_in: 3600,
  },
  defaultRole: {
    id: 'test-role-id-12345',
    name: 'default',
    description: 'Default role',
  },
  adminUser: {
    id: 'test-admin-user-id',
    username: 'admin',
    primaryEmail: 'admin@originvault.io',
  },
};

export const testEnvironmentVariables = {
  LOGTO_DEFAULT_ROLE_ID: 'test-role-id-12345',
  TEST_ISSUER_DID: 'did:test:issuer',
  ISSUER_DID_KEY: 'test-did-key',
  VAULT_ADDR: 'http://localhost:8200',
  VAULT_TOKEN: 'dev-root-token',
};






