import type { FastifyRequest, FastifyReply } from 'fastify';
import type { PostgresAdapter } from '@ove/storage';

/**
 * Tenant Context Middleware
 * 
 * Sets tenant context for RLS policies and request handling.
 * Extracts tenant from:
 * 1. X-Tenant-Id header
 * 2. Auth context (from unifiedAuth)
 * 3. Namespace DID from request
 */
export async function tenantContext(
  req: FastifyRequest,
  reply: FastifyReply,
  dbAdapter: PostgresAdapter
): Promise<void> {
  // Get tenant ID from header, auth context, or namespace
  let tenantId: string | undefined = req.headers['x-tenant-id'] as string | undefined;
  
  // Fallback to auth context
  if (!tenantId && req.auth?.tenantId) {
    tenantId = req.auth.tenantId;
  }

  // If tenant ID found, set PostgreSQL session variables for RLS
  if (tenantId) {
    const pool = dbAdapter.getPool();
    await pool.query('SET LOCAL app.current_tenant_id = $1', [tenantId]);
  }

  // Set user ID for RLS if available
  if (req.auth?.userId) {
    const pool = dbAdapter.getPool();
    await pool.query('SET LOCAL app.current_user_id = $1', [req.auth.userId]);
  }
}














