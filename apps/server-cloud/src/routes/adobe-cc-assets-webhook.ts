/**
 * Adobe Creative Cloud Assets Webhook Handler
 * 
 * Handles Creative Cloud Assets webhook events for real-time file and directory updates.
 * 
 * Events supported:
 * - Directory Created
 * - Directory Deleted
 * - Directory Updated
 * - File Created
 * - File Deleted
 * - File Updated
 * 
 * Endpoint: POST /api/adobe/cc-assets/webhook
 * 
 * OAuth 2.0 Callback: https://open-verifiable-auth.ngrok.app/callback
 */

import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import crypto from 'crypto';

export interface CCAssetsWebhookEvent {
  event: string;
  timestamp: string;
  data: {
    id: string;
    type: 'directory' | 'file';
    path: string;
    name: string;
    parentId?: string;
    size?: number;
    mimeType?: string;
    modifiedAt?: string;
    createdAt?: string;
    [key: string]: unknown;
  };
}

export interface CCAssetsWebhookPayload {
  events?: CCAssetsWebhookEvent[]; // Batch delivery
  event?: CCAssetsWebhookEvent; // Single delivery
  timestamp?: string;
  webhookId?: string;
}

/**
 * Verify Adobe Creative Cloud Assets webhook signature
 * Adobe uses OAuth client secret for HMAC-SHA256 signature verification
 */
function verifyWebhookSignature(
  payload: string,
  signature: string,
  clientSecret: string
): boolean {
  try {
    const expectedSignature = crypto
      .createHmac('sha256', clientSecret)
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
 * Verify Basic Auth using OAuth client credentials
 * Adobe may also use Basic Auth with clientId:clientSecret
 */
function verifyBasicAuth(
  authHeader: string,
  clientId: string,
  clientSecret: string
): boolean {
  try {
    if (!authHeader || !authHeader.startsWith('Basic ')) {
      return false;
    }
    
    const credentials = Buffer.from(authHeader.substring(6), 'base64').toString('utf-8');
    const [id, secret] = credentials.split(':');
    
    return id === clientId && secret === clientSecret;
  } catch (error) {
    console.error('Error verifying Basic Auth:', error);
    return false;
  }
}

/**
 * Handle directory.created event
 */
async function handleDirectoryCreated(
  event: CCAssetsWebhookEvent,
  fastify: FastifyInstance
): Promise<void> {
  fastify.log.info('Processing directory.created event', { 
    directoryId: event.data.id,
    path: event.data.path 
  });
  
  // TODO: Implement directory creation logic
  // - Store directory metadata
  // - Update directory index
  // - Notify relevant services
  
  fastify.log.warn('Directory created handler not yet implemented');
}

/**
 * Handle directory.deleted event
 */
async function handleDirectoryDeleted(
  event: CCAssetsWebhookEvent,
  fastify: FastifyInstance
): Promise<void> {
  fastify.log.info('Processing directory.deleted event', { 
    directoryId: event.data.id,
    path: event.data.path 
  });
  
  // TODO: Implement directory deletion logic
  // - Remove directory from index
  // - Clean up associated metadata
  // - Handle cascading deletions
  
  fastify.log.warn('Directory deleted handler not yet implemented');
}

/**
 * Handle directory.updated event
 */
async function handleDirectoryUpdated(
  event: CCAssetsWebhookEvent,
  fastify: FastifyInstance
): Promise<void> {
  fastify.log.info('Processing directory.updated event', { 
    directoryId: event.data.id,
    path: event.data.path 
  });
  
  // TODO: Implement directory update logic
  // - Update directory metadata
  // - Sync changes to index
  // - Notify relevant services
  
  fastify.log.warn('Directory updated handler not yet implemented');
}

/**
 * Handle file.created event
 */
async function handleFileCreated(
  event: CCAssetsWebhookEvent,
  fastify: FastifyInstance
): Promise<void> {
  fastify.log.info('Processing file.created event', { 
    fileId: event.data.id,
    path: event.data.path,
    mimeType: event.data.mimeType 
  });
  
  // TODO: Implement file creation logic
  // - Store file metadata
  // - Trigger C2PA analysis if applicable
  // - Update file index
  // - Generate trust credentials if needed
  
  fastify.log.warn('File created handler not yet implemented');
}

/**
 * Handle file.deleted event
 */
async function handleFileDeleted(
  event: CCAssetsWebhookEvent,
  fastify: FastifyInstance
): Promise<void> {
  fastify.log.info('Processing file.deleted event', { 
    fileId: event.data.id,
    path: event.data.path 
  });
  
  // TODO: Implement file deletion logic
  // - Remove file from index
  // - Clean up associated metadata
  // - Update trust registry if needed
  
  fastify.log.warn('File deleted handler not yet implemented');
}

/**
 * Handle file.updated event
 */
async function handleFileUpdated(
  event: CCAssetsWebhookEvent,
  fastify: FastifyInstance
): Promise<void> {
  fastify.log.info('Processing file.updated event', { 
    fileId: event.data.id,
    path: event.data.path,
    modifiedAt: event.data.modifiedAt 
  });
  
  // TODO: Implement file update logic
  // - Update file metadata
  // - Re-analyze C2PA if applicable
  // - Update trust credentials if needed
  // - Sync changes to index
  
  fastify.log.warn('File updated handler not yet implemented');
}

/**
 * Process a single webhook event
 */
async function processEvent(
  event: CCAssetsWebhookEvent,
  fastify: FastifyInstance
): Promise<void> {
  const eventType = event.event;
  
  switch (eventType) {
    case 'directory.created':
      await handleDirectoryCreated(event, fastify);
      break;
    case 'directory.deleted':
      await handleDirectoryDeleted(event, fastify);
      break;
    case 'directory.updated':
      await handleDirectoryUpdated(event, fastify);
      break;
    case 'file.created':
      await handleFileCreated(event, fastify);
      break;
    case 'file.deleted':
      await handleFileDeleted(event, fastify);
      break;
    case 'file.updated':
      await handleFileUpdated(event, fastify);
      break;
    default:
      fastify.log.info('Unhandled webhook event type', { eventType });
  }
}

/**
 * Register Adobe Creative Cloud Assets webhook routes
 */
export async function registerAdobeCCAssetsWebhookRoutes(
  fastify: FastifyInstance
): Promise<void> {
  // Use OAuth client credentials for webhook authentication
  const clientId = process.env.ADOBE_CLIENT_ID;
  const clientSecret = process.env.ADOBE_CLIENT_SECRET;
  
  if (!clientId || !clientSecret) {
    fastify.log.warn(
      'ADOBE_CLIENT_ID or ADOBE_CLIENT_SECRET not set. Webhook authentication will be disabled.'
    );
  }

  fastify.post('/api/adobe/cc-assets/webhook', async (request: FastifyRequest, reply: FastifyReply) => {
    // Try Basic Auth first (clientId:clientSecret)
    const authHeader = request.headers.authorization as string;
    
    // Also check for signature-based auth (HMAC-SHA256 with client secret)
    const signature = 
      (request.headers['x-adobe-signature'] as string) ||
      (request.headers['x-signature'] as string) ||
      (request.headers['x-webhook-signature'] as string);
    
    const deliveryStyle = (request.headers['x-delivery-style'] as string) || 'single';
    
    // Verify authentication if credentials are configured
    if (clientId && clientSecret) {
      let isAuthenticated = false;
      
      // Try Basic Auth verification
      if (authHeader) {
        isAuthenticated = verifyBasicAuth(authHeader, clientId, clientSecret);
      }
      
      // Try signature verification if Basic Auth didn't work
      if (!isAuthenticated && signature) {
        const rawBody = JSON.stringify(request.body);
        isAuthenticated = verifyWebhookSignature(rawBody, signature, clientSecret);
      }
      
      // If neither method authenticated and we have credentials, reject
      if (!isAuthenticated) {
        fastify.log.warn('Webhook authentication failed', {
          hasAuthHeader: !!authHeader,
          hasSignature: !!signature
        });
        return reply.status(401).send({ error: 'Authentication failed' });
      }
    } else {
      fastify.log.warn('Webhook received but OAuth credentials not configured');
    }

    const payload = request.body as CCAssetsWebhookPayload;

    try {
      // Handle batch delivery style
      if (deliveryStyle === 'batch' && payload.events) {
        fastify.log.info(`Processing batch of ${payload.events.length} events`);
        
        for (const event of payload.events) {
          await processEvent(event, fastify);
        }
      } 
      // Handle single delivery style
      else if (payload.event) {
        await processEvent(payload.event, fastify);
      }
      // Fallback: try to extract event from payload directly
      else if (payload.events && Array.isArray(payload.events) && payload.events.length > 0) {
        for (const event of payload.events) {
          await processEvent(event, fastify);
        }
      }
      else {
        fastify.log.warn('Invalid webhook payload structure', { payload });
        return reply.status(400).send({ error: 'Invalid webhook payload' });
      }

      // Always return 200 to acknowledge receipt
      return reply.status(200).send({ received: true });
    } catch (error) {
      fastify.log.error({ err: error }, 'Error processing webhook');
      // Still return 200 to prevent retries for processing errors
      // Log the error for manual investigation
      return reply.status(200).send({ received: true, error: 'Processing error logged' });
    }
  });

  fastify.log.info('✅ Adobe Creative Cloud Assets webhook routes registered at POST /api/adobe/cc-assets/webhook');
}

