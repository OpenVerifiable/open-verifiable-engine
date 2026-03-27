import type { FastifyReply, FastifyRequest } from 'fastify';

import { ErrorCodes } from '../errors/api-errors.js';
import type { ApiClient } from '../lib/api-key-store.js';
import { resolveClientFromApiKey } from '../lib/api-key-store.js';

const HEADER = 'x-ove-api-key';

function isPublicRoute(url: string): boolean {
  return url === '/health' || url === '/health/deep';
}

export async function authMiddleware(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  if (reply.sent) {
    return;
  }
  if (isPublicRoute(request.url.split('?')[0] ?? '')) {
    return;
  }

  if (process.env.AUTH_DISABLED === 'true' || process.env.AUTH_DISABLED === '1') {
    request.apiClient = {
      clientId: 'dev',
      scopes: ['sign', 'validate', 'evaluate'],
      rateLimitPerMinute: 10000,
    };
    return;
  }

  const key = request.headers[HEADER] as string | undefined;
  if (!key) {
    await reply.status(401).send({
      error: {
        code: ErrorCodes.AUTH_001,
        message: 'Missing X-OVE-Api-Key header',
        requestId: request.requestId,
      },
    });
    return;
  }

  const client = resolveClientFromApiKey(key);
  if (!client) {
    await reply.status(401).send({
      error: {
        code: ErrorCodes.AUTH_002,
        message: 'Invalid API key',
        requestId: request.requestId,
      },
    });
    return;
  }

  request.apiClient = client as ApiClient;
}
