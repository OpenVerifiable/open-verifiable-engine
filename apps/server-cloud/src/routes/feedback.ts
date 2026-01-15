import type { FastifyInstance } from 'fastify';
import type { PostgresAdapter } from '@ove/storage';
import { unifiedAuth } from '../middleware/unified-auth.js';
import { tenantContext } from '../middleware/tenant-context.js';
import { checkRole } from '../middleware/check-role.js';

/**
 * Feedback Routes
 * 
 * POST /api/v1/feedback - Submit feedback (optional auth)
 * GET /api/v1/feedback - List feedback (filtered by tenant/user)
 * GET /api/v1/feedback/:id - Get single feedback item
 * PATCH /api/v1/feedback/:id - Update feedback status (admin/owner only)
 */
export async function registerFeedbackRoutes(
  fastify: FastifyInstance,
  dbAdapter: PostgresAdapter,
  logtoIssuer?: string
) {
  const encryptionKey = process.env.EXTERNAL_DB_ENCRYPTION_KEY || 
                       process.env.ENCRYPTION_KEY || 
                       '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  const apiKeyService = dbAdapter.getAPIKeyService(encryptionKey);
  const pool = dbAdapter.getPool();

  /**
   * Submit feedback
   * Supports both authenticated and anonymous submissions
   */
  fastify.post('/api/v1/feedback', {
    schema: {
      tags: ['feedback'],
      description: 'Submit feedback (supports anonymous and authenticated submissions)',
      body: {
        type: 'object',
        required: ['type', 'title', 'description'],
        properties: {
          type: { 
            type: 'string', 
            enum: ['bug', 'feature', 'general', 'verification'],
            description: 'Type of feedback'
          },
          category: { 
            type: 'string',
            description: 'Category (e.g., c2pa, upload, verification, ui, api)'
          },
          title: { 
            type: 'string',
            description: 'Feedback title'
          },
          description: { 
            type: 'string',
            description: 'Feedback description'
          },
          priority: { 
            type: 'string', 
            enum: ['low', 'medium', 'high', 'critical'],
            description: 'Priority level'
          },
          metadata: { 
            type: 'object',
            description: 'Additional context (assetHash, verificationId, survey responses, etc.)'
          },
          entityId: {
            type: 'string',
            description: 'Optional DID of the entity providing feedback'
          }
        }
      },
      response: {
        201: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            status: { type: 'string' },
            message: { type: 'string' }
          }
        },
        400: {
          type: 'object',
          properties: {
            error: { type: 'string' },
            code: { type: 'string' }
          }
        }
      }
    },
    preHandler: [
      // Optional authentication - try to authenticate if header is present
      async (req, reply) => {
        if (req.headers.authorization) {
          const auth = await unifiedAuth(req, reply, apiKeyService, undefined, logtoIssuer);
          // Don't fail if auth is missing - allow anonymous feedback
          if (auth) {
            req.auth = auth;
          }
        }
      },
      // Set tenant context for RLS
      async (req, reply) => {
        await tenantContext(req, reply, dbAdapter);
      }
    ]
  }, async (request, reply) => {
    const { type, title, description, category, priority, metadata, entityId } = request.body as {
      type: string;
      title: string;
      description: string;
      category?: string;
      priority?: string;
      metadata?: Record<string, unknown>;
      entityId?: string;
    };

    const tenantId = request.auth?.tenantId || null;
    const controllerUserId = request.auth?.userId || null;
    const resolvedEntityId = entityId || request.auth?.userId || null;

    try {
      const query = `
        INSERT INTO feedback (
          tenant_id, 
          entity_id, 
          controller_user_id, 
          type, 
          category, 
          title, 
          description, 
          priority, 
          metadata
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING id, status, created_at
      `;

      const normalizedMetadata =
        typeof metadata === 'string'
          ? (() => {
              try {
                return JSON.parse(metadata);
              } catch {
                return {}; // fall back to empty object if parse fails
              }
            })()
          : metadata || {};

      const result = await pool.query(query, [
        tenantId,
        resolvedEntityId,
        controllerUserId,
        type,
        category || null,
        title,
        description,
        priority || 'medium',
        JSON.stringify(normalizedMetadata)
      ]);

      return (reply as any).code(201).send({
        id: result.rows[0].id,
        status: result.rows[0].status,
        message: 'Feedback submitted successfully'
      });
    } catch (error: unknown) {
      fastify.log.error({ err: error }, 'Error submitting feedback:');
      const message = error instanceof Error ? error.message : 'Failed to submit feedback';
      return (reply as any).code(500).send({
        error: message,
        code: 'FEEDBACK_SUBMISSION_ERROR'
      });
    }
  });

  /**
   * List feedback
   * Returns feedback filtered by tenant/user based on RLS policies
   */
  fastify.get('/api/v1/feedback', {
    schema: {
      tags: ['feedback'],
      description: 'List feedback (filtered by tenant/user with pagination)',
      querystring: {
        type: 'object',
        properties: {
          status: { 
            type: 'string', 
            enum: ['open', 'in_progress', 'resolved', 'closed']
          },
          type: { 
            type: 'string', 
            enum: ['bug', 'feature', 'general', 'verification']
          },
          limit: { 
            type: 'integer', 
            minimum: 1, 
            maximum: 100,
            default: 50
          },
          offset: { 
            type: 'integer', 
            minimum: 0,
            default: 0
          }
        }
      },
      response: {
        200: {
          type: 'object',
          properties: {
            feedback: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  type: { type: 'string' },
                  category: { type: 'string', nullable: true },
                  title: { type: 'string' },
                  description: { type: 'string' },
                  status: { type: 'string' },
                  priority: { type: 'string' },
                  metadata: { type: 'object' },
                  created_at: { type: 'string' },
                  updated_at: { type: 'string' }
                }
              }
            },
            total: { type: 'integer' },
            limit: { type: 'integer' },
            offset: { type: 'integer' }
          }
        }
      }
    },
    preHandler: [
      // Require authentication for listing feedback
      async (req, reply) => {
        const auth = await unifiedAuth(req, reply, apiKeyService, undefined, logtoIssuer);
        if (!auth) {
          return (reply as any).code(401).send({
            error: 'Authentication required',
            code: 'UNAUTHORIZED'
          });
        }
        req.auth = auth;
      },
      // Set tenant context for RLS
      async (req, reply) => {
        await tenantContext(req, reply, dbAdapter);
      },
      // Require FeedbackAdmin role
      checkRole('FeedbackAdmin')
    ]
  }, async (request, reply) => {
    const { status, type, limit = 50, offset = 0 } = request.query as {
      status?: string;
      type?: string;
      limit?: number;
      offset?: number;
    };

    try {
      // Build query with filters
      let query = 'SELECT * FROM feedback WHERE 1=1';
      const params: unknown[] = [];
      let paramIndex = 1;

      if (status) {
        query += ` AND status = $${paramIndex}`;
        params.push(status);
        paramIndex++;
      }

      if (type) {
        query += ` AND type = $${paramIndex}`;
        params.push(type);
        paramIndex++;
      }

      // Get total count
      const countQuery = query.replace('SELECT *', 'SELECT COUNT(*)');
      const countResult = await pool.query(countQuery, params);
      const total = parseInt(countResult.rows[0].count, 10);

      // Add pagination and ordering
      query += ` ORDER BY created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
      params.push(limit, offset);

      const result = await pool.query(query, params);

      // Parse JSONB metadata
      const feedback = result.rows.map(row => ({
        ...row,
        metadata: typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata,
        created_at: row.created_at?.toISOString(),
        updated_at: row.updated_at?.toISOString()
      }));

      return {
        feedback,
        total,
        limit,
        offset
      };
    } catch (error: unknown) {
      fastify.log.error({ err: error }, 'Error fetching feedback:');
      const message = error instanceof Error ? error.message : 'Failed to fetch feedback';
      return (reply as any).code(500).send({
        error: message,
        code: 'FEEDBACK_FETCH_ERROR'
      });
    }
  });

  /**
   * Get single feedback item
   */
  fastify.get('/api/v1/feedback/:id', {
    schema: {
      tags: ['feedback'],
      description: 'Get a single feedback item by ID',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' }
        },
        required: ['id']
      },
      response: {
        200: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            type: { type: 'string' },
            category: { type: 'string', nullable: true },
            title: { type: 'string' },
            description: { type: 'string' },
            status: { type: 'string' },
            priority: { type: 'string' },
            metadata: { type: 'object' },
            created_at: { type: 'string' },
            updated_at: { type: 'string' }
          }
        },
        404: {
          type: 'object',
          properties: {
            error: { type: 'string' }
          }
        }
      }
    },
    preHandler: [
      // Require authentication for viewing feedback
      async (req, reply) => {
        const auth = await unifiedAuth(req, reply, apiKeyService, undefined, logtoIssuer);
        if (!auth) {
          return (reply as any).code(401).send({
            error: 'Authentication required',
            code: 'UNAUTHORIZED'
          });
        }
        req.auth = auth;
      },
      async (req, reply) => {
        await tenantContext(req, reply, dbAdapter);
      },
      // Require FeedbackAdmin role
      checkRole('FeedbackAdmin')
    ]
  }, async (request, reply) => {
    const { id } = request.params as { id: string };

    try {
      const query = 'SELECT * FROM feedback WHERE id = $1';
      const result = await pool.query(query, [id]);

      if (result.rows.length === 0) {
        return (reply as any).code(404).send({ error: 'Feedback not found' });
      }

      const feedback = result.rows[0];
      return {
        ...feedback,
        metadata: typeof feedback.metadata === 'string' ? JSON.parse(feedback.metadata) : feedback.metadata,
        created_at: feedback.created_at?.toISOString(),
        updated_at: feedback.updated_at?.toISOString()
      };
    } catch (error: unknown) {
      fastify.log.error({ err: error }, 'Error fetching feedback:');
      const message = error instanceof Error ? error.message : 'Failed to fetch feedback';
      return (reply as any).code(500).send({
        error: message,
        code: 'FEEDBACK_FETCH_ERROR'
      });
    }
  });

  /**
   * Update feedback status
   * Only the feedback creator or admin can update
   */
  fastify.patch('/api/v1/feedback/:id', {
    schema: {
      tags: ['feedback'],
      description: 'Update feedback status (admin/owner only)',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' }
        },
        required: ['id']
      },
      body: {
        type: 'object',
        properties: {
          status: { 
            type: 'string', 
            enum: ['open', 'in_progress', 'resolved', 'closed']
          },
          priority: { 
            type: 'string', 
            enum: ['low', 'medium', 'high', 'critical']
          }
        }
      },
      response: {
        200: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            status: { type: 'string' },
            message: { type: 'string' }
          }
        },
        403: {
          type: 'object',
          properties: {
            error: { type: 'string' },
            code: { type: 'string' }
          }
        },
        404: {
          type: 'object',
          properties: {
            error: { type: 'string' }
          }
        }
      }
    },
    preHandler: [
      // Require authentication for updates
      async (req, reply) => {
        const auth = await unifiedAuth(req, reply, apiKeyService, undefined, logtoIssuer);
        if (!auth) {
          return; // Error already sent
        }
        req.auth = auth;
      },
      async (req, reply) => {
        await tenantContext(req, reply, dbAdapter);
      }
    ]
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { status, priority } = request.body as {
      status?: string;
      priority?: string;
    };

    if (!request.auth) {
      return (reply as any).code(401).send({
        error: 'Authentication required',
        code: 'AUTH_REQUIRED'
      });
    }

    try {
      // First, check if feedback exists and user has permission
      const checkQuery = 'SELECT controller_user_id, tenant_id FROM feedback WHERE id = $1';
      const checkResult = await pool.query(checkQuery, [id]);

      if (checkResult.rows.length === 0) {
        return (reply as any).code(404).send({ error: 'Feedback not found' });
      }

      const feedback = checkResult.rows[0];
      const isOwner = feedback.controller_user_id === request.auth.userId;
      
      // Check if user has FeedbackAdmin role
      const userRoles = (request.auth as { roles?: string[] }).roles || [];
      const isFeedbackAdmin = userRoles.includes('FeedbackAdmin');

      // Only owner or FeedbackAdmin can update
      if (!isOwner && !isFeedbackAdmin) {
        return (reply as any).code(403).send({
          error: 'Permission denied. Only feedback admins or the feedback owner can update feedback.',
          code: 'PERMISSION_DENIED'
        });
      }

      // Build update query
      const updates: string[] = [];
      const params: unknown[] = [];
      let paramIndex = 1;

      if (status) {
        updates.push(`status = $${paramIndex}`);
        params.push(status);
        paramIndex++;
      }

      if (priority) {
        updates.push(`priority = $${paramIndex}`);
        params.push(priority);
        paramIndex++;
      }

      if (updates.length === 0) {
        return (reply as any).code(400).send({
          error: 'No fields to update',
          code: 'NO_UPDATES'
        });
      }

      updates.push(`updated_at = NOW()`);
      params.push(id);

      const updateQuery = `
        UPDATE feedback 
        SET ${updates.join(', ')}
        WHERE id = $${paramIndex}
        RETURNING id, status, priority
      `;

      const result = await pool.query(updateQuery, params);

      return {
        id: result.rows[0].id,
        status: result.rows[0].status,
        message: 'Feedback updated successfully'
      };
    } catch (error: unknown) {
      fastify.log.error({ err: error }, 'Error updating feedback:');
      const message = error instanceof Error ? error.message : 'Failed to update feedback';
      return (reply as any).code(500).send({
        error: message,
        code: 'FEEDBACK_UPDATE_ERROR'
      });
    }
  });
}

