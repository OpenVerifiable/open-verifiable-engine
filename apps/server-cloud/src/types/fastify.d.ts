import 'fastify';

declare module 'fastify' {
  interface FastifyRequest {
    user?: {
      entityId?: string;
      [key: string]: unknown;
    };
    auth?: {
      userId?: string;
      tenantId?: string;
      scopes?: string[];
      tier?: string;
      roles?: string[];
      type: 'vp_api_key' | 'studio_api_key' | 'jwt';
    };
  }
}





