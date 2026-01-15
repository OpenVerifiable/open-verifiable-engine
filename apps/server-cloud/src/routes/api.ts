// @ts-nocheck
import type { FastifyInstance } from 'fastify';
import { VcBuilder, LocalSigner } from '@ove/vc';
import type { CheqdStudioClient } from '@ove/studio-client';

/**
 * API Metadata and Verification Routes
 * 
 * GET /.well-known/presentation.json - Get API self-presentation (VP containing credential)
 * GET /whoami - Get API identity information (fetches from .well-known)
 * GET /api/v1/api/spec - Get OpenAPI spec (JSON)
 * GET /api/v1/api/spec.yaml - Get OpenAPI spec (YAML)
 * POST /api/v1/api/spec/anchor - Anchor OpenAPI spec as DLR (admin)
 */
export async function registerAPIRoutes(
  fastify: FastifyInstance,
  issuerDid: string, // Issuer DID for anchoring (from ove-init config, env, or serviceDid fallback)
  studioClient?: CheqdStudioClient
) {
  const apiVersion = process.env.npm_package_version || '0.0.1';
  const publicEndpoint = process.env.OVE_PUBLIC_ENDPOINT || 'http://localhost:3000';
  const specDlrId = process.env.OVE_API_SPEC_DLR_ID; // Set after anchoring spec

  /**
   * Generate API credential (internal helper)
   */
  async function generateAPICredential() {
    // Use the issuer DID passed in (already has fallback logic)
    const did = issuerDid || 'did:web:localhost:ove-engine';
    
    const vcBuilder = new VcBuilder();
    const credential = vcBuilder.createPoU(
      `api-${apiVersion}`,
      'application/json',
      0,
      did
    );

    credential.type = ['VerifiableCredential', 'APICredential'];
      credential.credentialSubject = {
        id: `${publicEndpoint}/whoami`,
        apiVersion,
        apiEndpoint: publicEndpoint,
        specDlrId: specDlrId || undefined,
        specUrl: `${publicEndpoint}/api/v1/api/spec`,
        issuerDid: did,
        presentationUrl: `${publicEndpoint}/.well-known/presentation.json`
      } as Record<string, unknown>;

    const privateKeyPem = process.env.OVE_SIGNING_KEY || process.env.ENCRYPTION_KEY;
    const signer = privateKeyPem 
      ? new LocalSigner(privateKeyPem)
      : new LocalSigner();

    return await signer.sign(credential);
  }

  /**
   * Get API self-presentation at .well-known/presentation.json
   * Returns a Verifiable Presentation containing the API credential
   * Follows RFC 5785 well-known URI pattern
   */
  fastify.get('/.well-known/presentation.json', {
    schema: {
      tags: ['api'],
      description: 'Get API self-presentation at .well-known/presentation.json (RFC 5785)',
      response: {
        200: {
          type: 'object',
          description: 'Verifiable Presentation containing API credential',
          properties: {
            '@context': { type: 'array', items: { type: 'string' } },
            type: { type: 'array', items: { type: 'string' } },
            verifiableCredential: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  '@context': { type: 'array', items: { type: 'string' } },
                  id: { type: 'string' },
                  type: { type: 'array', items: { type: 'string' } },
                  issuer: { type: 'string' },
                  issuanceDate: { type: 'string' },
                  validFrom: { type: 'string' },
                  credentialSubject: { 
                    type: 'object',
                    additionalProperties: true
                  },
                  proof: { 
                    type: 'object',
                    additionalProperties: true
                  }
                }
              }
            },
            proof: { type: 'object' }
          }
        }
      }
    }
  }, async (req, reply) => {
    try {
      // Set cache headers for well-known endpoint (RFC 5785 recommends caching)
      reply.header('Cache-Control', 'public, max-age=3600');
      reply.header('Content-Type', 'application/json');

      const credential = await generateAPICredential();

      // Return as Verifiable Presentation
      // For now, return VP with single credential (can add holder proof later)
      const presentation = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiablePresentation'],
        verifiableCredential: [credential],
        // Note: VP proof can be added if holder authentication is needed
      };

      return presentation;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate API presentation';
      fastify.log.error({ err: error }, 'Error generating API presentation:');
      return (reply as any).code(500).send({
        error: message,
        code: 'API_PRESENTATION_ERROR'
      });
    }
  });

  /**
   * Get API identity information
   * Returns API metadata, fetching credential from .well-known/presentation.json
   */
  fastify.get('/whoami', {
    schema: {
      tags: ['api'],
      description: 'Get API identity information (whoami endpoint)',
      response: {
        200: {
          type: 'object',
          description: 'API identity information',
          properties: {
            credential: {
              type: 'object',
              description: 'API credential from .well-known/presentation.json',
              additionalProperties: true
            },
            presentationUrl: { type: 'string' },
            apiVersion: { type: 'string' },
            apiEndpoint: { type: 'string' },
            specUrl: { type: 'string' },
            specDlrId: { type: 'string', nullable: true }
          }
        }
      }
    }
  }, async (req, reply) => {
    try {
      // Fetch the presentation from .well-known
      const presentationUrl = `${publicEndpoint}/.well-known/presentation.json`;
      const credential = await generateAPICredential();

      return {
        credential,
        presentationUrl,
        apiVersion,
        apiEndpoint: publicEndpoint,
        specUrl: `${publicEndpoint}/api/v1/api/spec`,
        specDlrId: specDlrId || null
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to get API identity';
      fastify.log.error({ err: error }, 'Error getting API identity:');
      return (reply as any).code(500).send({
        error: message,
        code: 'API_IDENTITY_ERROR'
      });
    }
  });

  /**
   * Get OpenAPI spec (JSON)
   */
  fastify.get('/api/v1/api/spec', {
    schema: {
      tags: ['api'],
      description: 'Get OpenAPI specification in JSON format',
      response: {
        200: {
          type: 'object',
          description: 'OpenAPI 3.0 specification',
          additionalProperties: true
        }
      }
    }
  }, async (req, reply) => {
    try {
      // Fastify Swagger plugin exposes the spec
      const spec = fastify.swagger();
      return spec;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate OpenAPI spec';
      fastify.log.error({ err: error }, 'Error generating OpenAPI spec:');
      return (reply as any).code(500).send({
        error: message,
        code: 'API_SPEC_ERROR'
      });
    }
  });

  /**
   * Get OpenAPI spec (YAML)
   */
  fastify.get('/api/v1/api/spec.yaml', {
    schema: {
      tags: ['api'],
      description: 'Get OpenAPI specification in YAML format',
      response: {
        200: {
          type: 'string',
          description: 'OpenAPI 3.0 specification in YAML'
        }
      }
    }
  }, async (req, reply) => {
    try {
      const spec = fastify.swagger({ yaml: true });
      reply.type('text/yaml');
      return spec;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate OpenAPI spec';
      fastify.log.error({ err: error }, 'Error generating OpenAPI spec:');
      return (reply as any).code(500).send({
        error: message,
        code: 'API_SPEC_ERROR'
      });
    }
  });

  /**
   * Anchor OpenAPI spec as DLR (admin endpoint)
   * This should be called during initialization or when spec changes
   */
  fastify.post('/api/v1/api/spec/anchor', {
    schema: {
      tags: ['api'],
      description: 'Anchor OpenAPI spec as DLR on cheqd-testnet (admin only)',
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            dlrId: { type: 'string' },
            txHash: { type: 'string' },
            specUrl: { type: 'string' }
          }
        }
      }
    }
  }, async (req, reply) => {
    if (!studioClient) {
      return (reply as any).code(503).send({
        error: 'Cheqd Studio not configured',
        code: 'STUDIO_NOT_CONFIGURED'
      });
    }

    try {
      // Use the issuer DID passed in (already has fallback logic)
      if (!issuerDid) {
        return (reply as any).code(400).send({
          error: 'Issuer DID not configured',
          code: 'ISSUER_DID_MISSING'
        });
      }

      // Get OpenAPI spec
      const spec = fastify.swagger();
      const specJson = JSON.stringify(spec, null, 2);
      const specHash = Buffer.from(specJson).toString('base64').substring(0, 32);

      // Anchor spec as DLR
      // Get customerId from environment (can be overridden per-request if needed)
      const customerId = process.env.CHEQD_STUDIO_CUSTOMER_ID || undefined;
      
      const anchorResult = await studioClient.anchorProof({
        type: 'pou', // Using 'pou' type for now, could add 'api-spec' type later
        assetHash: `api-spec-${specHash}`,
        issuerDid,
        network: 'cheqd-testnet',
        customerId: customerId
      });

      // Store DLR ID in environment or database for future reference
      // For now, return it in response
      fastify.log.info(`OpenAPI spec anchored as DLR: ${anchorResult.dlrId}`);

      return {
        success: true,
        dlrId: anchorResult.dlrId,
        txHash: anchorResult.txHash,
        specUrl: `${publicEndpoint}/api/v1/api/spec`
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to anchor API spec';
      fastify.log.error({ err: error }, 'Error anchoring API spec:');
      return (reply as any).code(500).send({
        error: message,
        code: 'ANCHOR_ERROR'
      });
    }
  });
}

