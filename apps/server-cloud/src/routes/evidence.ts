import type { FastifyInstance } from 'fastify';
import { Engine } from '@ove/engine-core';
import { PresentationHandler } from '@ove/vc';
import { unifiedAuth } from '../middleware/unified-auth.js';
import type { PostgresAdapter } from '@ove/storage';
import { generateTestDidKey } from '@ove/storage/src/utils/did-key-generator.js';
import type { VerifiablePresentation } from '@openverifiable/open-verifiable-id-sdk';

/**
 * Evidence Access Routes
 * 
 * POST /evidence/:hash/request-access - Request access to encrypted evidence via VP
 */
export async function registerEvidenceRoutes(
  fastify: FastifyInstance,
  engine: Engine,
  dbAdapter: PostgresAdapter
) {
  const presentationHandler = new PresentationHandler();
  // Use EXTERNAL_DB_ENCRYPTION_KEY or fall back to ENCRYPTION_KEY, or use dev default
  const encryptionKey = process.env.EXTERNAL_DB_ENCRYPTION_KEY || 
                       process.env.ENCRYPTION_KEY || 
                       '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'; // Dev default
  const apiKeyService = dbAdapter.getAPIKeyService(encryptionKey);

  /**
   * Request access to encrypted evidence by presenting VP
   * 
   * CAWG 1.2 PR2 compliant:
   * - Over-the-wire VP
   * - Selective disclosure
   * - Custody/UseRights verification
   */
  fastify.post('/evidence/:hash/request-access', {
    preHandler: [async (req, reply) => {
      // Use unified auth but allow VP-based access
      // VP verifier is initialized at server startup
      // For now, we'll pass undefined - in production, this should come from server context
      // TODO: Pass vpVerifier from server.ts to routes
      const auth = await unifiedAuth(
        req,
        reply,
        apiKeyService,
        undefined, // VP verifier from server context
        process.env.LOGTO_ISSUER
      );
      
      if (!auth) {
        return; // Error already sent
      }
      
      req.auth = auth;
    }],
    schema: {
      tags: ['evidence'],
      description: 'Request access to encrypted evidence via Verifiable Presentation',
      params: {
        type: 'object',
        properties: {
          hash: { type: 'string' }
        }
      },
      body: {
        type: 'object',
        required: ['presentation'],
        properties: {
          presentation: { type: 'object' }
        }
      }
    }
  }, async (req, reply) => {
    const { hash } = req.params as { hash: string };
    const { presentation } = req.body as { presentation: Record<string, unknown> };

    // Create presentation request for evidence access
    // Use OVE_ENGINE_DID if configured, otherwise generate deterministic did:key
    const verifierDid = process.env.OVE_ENGINE_DID || generateTestDidKey('engine');
    const request = presentationHandler.createPresentationRequest(
      ['CustodyCredential', 'UseRightsCredential'],
      {
        CustodyCredential: ['custodyOf'],
        UseRightsCredential: ['asset', 'rights'],
      },
      verifierDid
    );

    // Validate VP
    const validation = await presentationHandler.validatePresentation(
      presentation as unknown as VerifiablePresentation,
      request
    );

    if (!validation.valid) {
      return reply.code(403).send({ 
        error: 'Invalid presentation',
        errors: validation.errors 
      });
    }

    // Check if VP grants access to this hash
    const accessCheck = presentationHandler.checkResourceAccess(
      presentation as unknown as VerifiablePresentation,
      hash,
      ['CustodyCredential', 'UseRightsCredential']
    );

    if (!accessCheck.granted) {
      return reply.code(403).send({ 
        error: 'Presentation does not grant access to this resource',
        errors: accessCheck.errors 
      });
    }

    // Get the record
    const record = await engine.verify(hash);

    if (!record) {
      return reply.code(404).send({ error: 'Record not found' });
    }

    // Decrypt evidence (if caller has permission)
    // In production, this would use the encryption service
    // For now, return that access was granted
    return {
      accessGranted: true,
      accessGrantedVia: 'verifiable_presentation',
      revealedClaims: validation.revealed,
      record: {
        hash: record.assetHash,
        entityId: record.entityId,
        metadata: record.metadata,
        c2paPresent: !!record.c2paSummary?.hasManifest,
      },
      // Note: Encrypted data decryption would happen here
      // encryptedData: await encryptionService.decrypt(record.encryptedData)
    };
  });
}

