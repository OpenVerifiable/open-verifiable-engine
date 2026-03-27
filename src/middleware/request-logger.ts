import { appendFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

import type { FastifyReply, FastifyRequest } from 'fastify';

const LOG_PATH = process.env.OVE_REQUEST_LOG_PATH;

export async function assignRequestId(
  request: FastifyRequest,
  _reply: FastifyReply,
): Promise<void> {
  request.requestId =
    (request.headers['x-request-id'] as string | undefined) ?? request.id;
}

export function logOnResponse(
  request: FastifyRequest,
  reply: FastifyReply,
  done: () => void,
): void {
  const line = JSON.stringify({
    requestId: request.requestId,
    clientId: request.apiClient?.clientId ?? null,
    method: request.method,
    url: request.url,
    status: reply.statusCode,
    duration_ms: reply.elapsedTime ?? null,
    manifestHash: request.manifestHash ?? null,
    ...(request.audit ?? {}),
  });
  request.log.info(line);
  if (LOG_PATH) {
    try {
      mkdirSync(path.dirname(LOG_PATH), { recursive: true });
      appendFileSync(LOG_PATH, line + '\n', 'utf8');
    } catch {
      // ignore
    }
  }
  done();
}
