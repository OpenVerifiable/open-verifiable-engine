import type { FastifyError, FastifyRequest, FastifyReply } from 'fastify';

export interface ErrorResponse {
  error: string;
  code: string;
  statusCode?: number;
}

export function errorHandler(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply
) {
  request.log.error(error);

  const response: ErrorResponse = {
    error: error.message || 'Internal Server Error',
    code: error.code || 'INTERNAL_ERROR',
    statusCode: error.statusCode || 500
  };

  reply.status(response.statusCode || 500).send(response);
}



