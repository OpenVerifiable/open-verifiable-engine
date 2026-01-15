/**
 * Type definitions for dev-cluster provisioning scripts
 */

export interface VaultConfig {
  addr: string;
  token: string;
  debug?: boolean; // Enable debug logging for Vault operations
}

export interface LogtoConfig {
  baseUrl: string;
  adminUsername: string;
  adminPassword: string;
}

export interface ApiKeyResult {
  apiKey: string;
  hash: string;
  fingerprint: string;
  customerId: string;
  userId: string;
}

export interface LogtoApiResponse<T = any> {
  body: T;
  statusCode: number;
}

export interface Application {
  id: string;
  name: string;
  type: 'SPA' | 'MachineToMachine';
  secret?: string;
  oidcClientMetadata?: {
    redirectUris?: string[];
    postLogoutRedirectUris?: string[];
  };
}

export interface ApplicationConfig {
  id: string;
  secret?: string;
  name: string;
  type: 'SPA' | 'MachineToMachine';
}

export interface Role {
  id: string;
  name: string;
  type: 'User' | 'MachineToMachine';
  description?: string;
}

export interface RoleConfig {
  id: string;
  name: string;
  type: 'User' | 'MachineToMachine';
}

export interface WebhookConfig {
  id: string;
  secret: string;
  name: string;
  url: string;
}

export interface Scope {
  id: string;
  name: string;
  description?: string;
}

export interface Resource {
  id: string;
  name: string;
  indicator: string;
}

export interface User {
  id: string;
  username: string;
  primaryEmail: string;
  name?: string;
}

export interface ProvisionState {
  logtoInitialized: boolean;
  vaultInitialized: boolean;
  adminUserCreated: boolean;
  apiKeyCreated: boolean;
  studioMigrationsRun: boolean;
}

export interface UrlConfiguration {
  frontendUrl?: string;
  tunnelUrl?: string;
  frontendRedirectUris: string[];
  frontendPostLogoutUris: string[];
}

export interface EmailConnectorConfig {
  apiKey: string;
  fromEmail: string;
  fromName: string;
  templates: Array<{
    usageType: 'SignIn' | 'Register' | 'ForgotPassword' | 'Generic' | 'MfaVerification';
    type: string;
    subject: string;
    content: string;
  }>;
}

export interface SignInExperienceConfig {
  color?: {
    primaryColor?: string;
    darkPrimaryColor?: string;
    isDarkModeEnabled?: boolean;
  };
  signIn?: {
    methods: Array<{
      identifier: 'username' | 'email';
      password: boolean;
      verificationCode: boolean;
      isPasswordPrimary: boolean;
    }>;
  };
  signUp?: {
    identifiers: string[];
    password: boolean;
    verify: boolean;
  };
  mfa?: {
    factors: string[];
    policy: 'Mandatory' | 'UserControlled';
    organizationRequiredMfaPolicy?: string;
  };
}

export interface TestIssuerDidConfig {
  did: string;
  privateKeyHex?: string;
  publicKeyHex?: string;
  didKey?: string; // Can be mnemonic, hex, or base64
}

export interface DatabaseQueryResult {
  rows: any[];
  rowCount: number;
}

export interface DockerComposeOptions {
  detach?: boolean;
  volumes?: boolean;
  noDeps?: boolean;
  forceRecreate?: boolean;
  envFile?: string; // Optional env file path (defaults to ../../.env from compose dir)
}

export interface PsqlOptions {
  host?: string;
  user?: string;
  database: string;
  query: string;
}


