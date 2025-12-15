import type { FastifyRequest, FastifyReply } from 'fastify';

/**
 * Middleware to check if user has a specific role
 * @param requiredRole - The role name required (e.g., 'FeedbackAdmin')
 */
export function checkRole(requiredRole: string) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const auth = (request as FastifyRequest & { auth?: { userId?: string; roles?: string[] } }).auth;
    
    if (!auth || !auth.userId) {
      return reply.code(401).send({
        error: 'Authentication required',
        code: 'UNAUTHORIZED'
      });
    }

    // Check if user has the required role
    // Logto includes roles in the token claims
    const userRoles = auth.roles || [];
    
    if (!userRoles.includes(requiredRole)) {
      return reply.code(403).send({
        error: `Access denied. Required role: ${requiredRole}`,
        code: 'INSUFFICIENT_PERMISSIONS'
      });
    }
  };
}



