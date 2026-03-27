declare module 'fastify' {
  interface FastifyRequest {
    apiClient?: {
      clientId: string;
      scopes: string[];
      rateLimitPerMinute: number;
    };
    requestId?: string;
    manifestHash?: string | null;
    /** Populated on /v1/sign and /v1/validate for structured audit logs */
    audit?: {
      inputSha256?: string;
      inputBytes?: number;
      /** Raw or hashed filename hint depending on NODE_ENV */
      fileNameHint?: string;
      trustReportPresent?: boolean;
      mimeType?: string;
    };
  }
}
