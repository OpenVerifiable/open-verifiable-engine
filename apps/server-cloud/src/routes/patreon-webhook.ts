/**
 * Patreon Webhook Handler
 * 
 * Story 2.3: Webhook Handler (Pledge Create/Update/Delete)
 * 
 * Handles Patreon webhook events for real-time access permission updates.
 * 
 * Endpoint: POST /api/patreon/webhook
 */

import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import crypto from 'crypto';

export interface PatreonWebhookEvent {
  data: {
    id: string;
    type: string;
    attributes: Record<string, unknown>;
  };
  included?: Array<{
    id: string;
    type: string;
    attributes: Record<string, unknown>;
  }>;
}

export interface PatreonWebhookPayload {
  data: PatreonWebhookEvent;
  meta?: {
    event_type: string;
  };
}

/**
 * Verify Patreon webhook signature
 * Patreon signs webhooks with HMAC-SHA256
 */
function verifyWebhookSignature(
  payload: string,
  signature: string,
  secret: string
): boolean {
  try {
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(payload)
      .digest('hex');
    
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature)
    );
  } catch (error) {
    console.error('Error verifying webhook signature:', error);
    return false;
  }
}

/**
 * Handle pledge:create event
 */
async function handlePledgeCreate(
  event: PatreonWebhookEvent,
  fastify: FastifyInstance
): Promise<void> {
  fastify.log.info({ eventId: event.data.id }, 'Processing pledge:create event');
  
  // TODO: Implement pledge creation logic
  // - Extract patron user ID
  // - Extract creator campaign ID
  // - Extract tier ID
  // - Update access permissions in vault
  // - Notify creator if needed
  
  fastify.log.warn('Pledge create handler not yet implemented');
}

/**
 * Handle pledge:update event
 */
async function handlePledgeUpdate(
  event: PatreonWebhookEvent,
  fastify: FastifyInstance
): Promise<void> {
  fastify.log.info({ eventId: event.data.id }, 'Processing pledge:update event');
  
  // TODO: Implement pledge update logic
  // - Check if tier changed
  // - Update access permissions accordingly
  // - Handle upgrade/downgrade scenarios
  
  fastify.log.warn('Pledge update handler not yet implemented');
}

/**
 * Handle pledge:delete event
 */
async function handlePledgeDelete(
  event: PatreonWebhookEvent,
  fastify: FastifyInstance
): Promise<void> {
  fastify.log.info({ eventId: event.data.id }, 'Processing pledge:delete event');
  
  // TODO: Implement pledge deletion logic
  // - Revoke access permissions
  // - Clean up patron associations
  // - Notify creator if needed
  
  fastify.log.warn('Pledge delete handler not yet implemented');
}

/**
 * Register Patreon webhook routes
 */
export async function registerPatreonWebhookRoutes(
  fastify: FastifyInstance
): Promise<void> {
  const webhookSecret = process.env.PATREON_WEBHOOK_SECRET;
  
  if (!webhookSecret) {
    fastify.log.warn(
      'PATREON_WEBHOOK_SECRET not set. Webhook signature verification will be disabled.'
    );
  }

  fastify.post('/api/patreon/webhook', async (request: FastifyRequest, reply: FastifyReply) => {
    const signature = request.headers['x-patreon-signature'] as string;
    const eventType = request.headers['x-patreon-event'] as string;
    
    if (!signature && webhookSecret) {
      fastify.log.warn('Missing webhook signature');
      return reply.status(401).send({ error: 'Missing signature' });
    }

    // Get raw body for signature verification
    const rawBody = JSON.stringify(request.body);
    
    // Verify signature if secret is configured
    if (webhookSecret && signature) {
      const isValid = verifyWebhookSignature(rawBody, signature, webhookSecret);
      if (!isValid) {
        fastify.log.warn('Invalid webhook signature');
        return reply.status(401).send({ error: 'Invalid signature' });
      }
    }

    const payload = request.body as PatreonWebhookPayload;
    const event = payload.data;

    if (!event || !event.data) {
      return reply.status(400).send({ error: 'Invalid webhook payload' });
    }

    // Route to appropriate handler based on event type
    switch (eventType) {
      case 'pledge:create':
        await handlePledgeCreate(event, fastify);
        break;
      case 'pledge:update':
        await handlePledgeUpdate(event, fastify);
        break;
      case 'pledge:delete':
        await handlePledgeDelete(event, fastify);
        break;
      default:
        fastify.log.info({ eventType }, 'Unhandled webhook event type');
    }

    // Always return 200 to acknowledge receipt
    return reply.status(200).send({ received: true });
  });

  fastify.log.info('✅ Patreon webhook routes registered at POST /api/patreon/webhook');
}








