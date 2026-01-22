/**
 * Generated from C2PA Conformance Configuration.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * Machine-readable configuration for C2PA Generator Product conformance automation. References official C2PA schemas from https://github.com/c2pa-org/conformance-public
 */
export interface C2PAConformanceConfiguration {
  product: {
    /**
     * Product name (user-facing)
     */
    name: string;
    /**
     * Product version (semver recommended)
     */
    version?: string;
    /**
     * Legal organization name
     */
    organization: string;
    /**
     * X.509 Distinguished Name fields for C2PA claim signing certificate. See C2PA Certificate Policy and claimSigningLeaf.al1.cert.schema.json
     */
    distinguishedName: {
      /**
       * Common Name (OID 2.5.4.3) - product name and/or model
       */
      cn: string;
      /**
       * Organization (OID 2.5.4.10) - legal name of applicant
       */
      o: string;
      /**
       * Organizational Unit (OID 2.5.4.11) - optional
       */
      ou?: string;
      /**
       * Country (OID 2.5.4.6) - two-letter ISO 3166-1 alpha-2 code
       */
      c: string;
    };
    /**
     * High-level product description for submission
     */
    description?: string;
  };
  implementation: {
    /**
     * C2PA Implementation Class
     */
    class: "edge" | "backend" | "distributed";
    /**
     * Target Max Assurance Level
     */
    targetLevel: number;
    capabilities: {
      /**
       * MIME types supported for manifest generation
       *
       * @minItems 1
       */
      generator: [string, ...string[]];
      /**
       * MIME types supported for manifest validation
       *
       * @minItems 1
       */
      validator?: [string, ...string[]];
    };
  };
  security: {
    keyStorage: {
      /**
       * Key storage method (Level 1: vault-kv or file-encrypted)
       */
      method: "vault-kv" | "vault-transit" | "file-encrypted" | "aws-kms" | "azure-kv" | "gcp-kms";
      encryption?: "aes-256-gcm" | "hardware-backed";
      accessControl?: "vault-policy" | "iam-role" | "rbac" | "process-isolation";
      rotation?: {
        enabled?: boolean;
        /**
         * Days before expiry to warn
         */
        warningDays?: number;
        /**
         * Automatic rotation (Level 2 feature)
         */
        automatic?: boolean;
      };
    };
    certificates: {
      /**
       * Certificate Authority from C2PA Trust List
       */
      provider: "ssl.com" | "digicert" | "globalsign" | "manual";
      enrollmentMethod?: "api" | "acme" | "manual";
      apiConfig?: {
        endpoint?: string;
        profileId?: string;
        productId?: string;
      };
    };
    hosting: {
      /**
       * Hosting provider
       */
      provider: "ovhcloud" | "aws" | "gcp" | "azure" | "docker" | "self-hosted";
      /**
       * Cloud region or location
       */
      region: string;
      deployment?: "docker" | "kubernetes" | "vm" | "serverless";
      iam?: {
        enabled?: boolean;
        /**
         * IAM policy identifiers or paths
         */
        policies?: string[];
      };
      tls?: {
        version?: "1.2" | "1.3";
        provider?: "caddy" | "nginx" | "cloud-lb" | "manual";
      };
    };
    vulnerabilityManagement?: {
      scanFrequency?: "daily" | "weekly" | "on-push" | "on-pr";
      remediationSLA?: {
        /**
         * Days to remediate CRITICAL vulnerabilities
         */
        critical?: number;
        /**
         * Days to remediate HIGH vulnerabilities
         */
        high?: number;
        /**
         * Days to remediate MEDIUM vulnerabilities
         */
        medium?: number;
      };
      /**
       * Security scanning tools to use
       */
      tools?: ("trivy" | "osv-scanner" | "grype" | "snyk" | "npm-audit")[];
    };
  };
  /**
   * Optional automation configuration
   */
  automation?: {
    /**
     * Enable automatic document generation
     */
    documentGeneration?: boolean;
    /**
     * Enable automatic evidence collection
     */
    evidenceCollection?: boolean;
  };
}
