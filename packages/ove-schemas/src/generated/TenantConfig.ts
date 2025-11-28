/**
 * Generated from TenantConfig.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * Configuration for a multi-tenant environment in OVE
 */
export interface TenantConfig {
  /**
   * Unique identifier for the tenant
   */
  tenantId: string;
  /**
   * Display name of the tenant
   */
  name: string;
  /**
   * Decentralized Identifier for the tenant
   */
  did: string;
  branding?: {
    logoUrl?: string;
    primaryColor?: string;
    secondaryColor?: string;
  };
  quotas?: {
    maxUploadsPerMonth?: number;
    storageLimitGB?: number;
  };
  policy?: {
    defaultAccessLevel?: "public" | "private" | "restricted";
    requireC2PA?: boolean;
  };
}
