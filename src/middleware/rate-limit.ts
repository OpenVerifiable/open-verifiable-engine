import type { FastifyReply, FastifyRequest } from 'fastify';

import { ErrorCodes } from '../errors/api-errors.js';

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

function windowMs(): number {
  return 60_000;
}

export async function rateLimitMiddleware(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  if (reply.sent) {
    return;
  }
  const url = request.url.split('?')[0] ?? '';
  if (url === '/health' || url === '/health/deep') {
    return;
  }

  const client = request.apiClient;
  const id = client?.clientId ?? 'anonymous';
  const limit = client?.rateLimitPerMinute ?? 60;
  const now = Date.now();
  let b = buckets.get(id);
  if (!b || now >= b.resetAt) {
    b = { count: 0, resetAt: now + windowMs() };
    buckets.set(id, b);
  }

  b.count += 1;
  const remaining = Math.max(0, limit - b.count);
  reply.header('X-RateLimit-Limit', String(limit));
  reply.header('X-RateLimit-Remaining', String(remaining));
  reply.header('X-RateLimit-Reset', String(Math.ceil(b.resetAt / 1000)));

  if (b.count > limit) {
    await reply.status(429).send({
      error: {
        code: ErrorCodes.RATE_001,
        message: 'Rate limit exceeded',
        requestId: request.requestId,
        retryAfterSeconds: Math.ceil((b.resetAt - now) / 1000),
      },
    });
  }
}
