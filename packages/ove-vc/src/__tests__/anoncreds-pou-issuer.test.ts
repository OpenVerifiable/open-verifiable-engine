
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Agent } from '@credo-ts/core';
import { AnonCredsModule } from '@credo-ts/anoncreds';
import { AskarModule } from '@credo-ts/askar';
import { ariesAskar } from '@hyperledger/aries-askar-nodejs';
import { registerAriesAskar } from '@hyperledger/aries-askar-shared';
import { anoncreds } from '@hyperledger/anoncreds-nodejs';
import { registerAnoncreds } from '@hyperledger/anoncreds-shared';
import { AnonCredsPoUIssuer } from '../credo/anoncreds-pou-issuer.js';
import { PoUCredential } from '@ove/schemas';
import { agentDependencies } from '@credo-ts/node';

// Explicitly register the native bindings
registerAriesAskar({ askar: ariesAskar });
registerAnoncreds({ lib: anoncreds });

// Mock InMemoryRegistry to satisfy interface but not rely on real network
class MockRegistry {
  public readonly supportedIdentifier = /.*/;
  
  async getSchema() { return { schema: {}, schemaId: 'mock-schema-id', resolutionMetadata: {}, schemaMetadata: {} }; }
  async registerSchema(agentContext: unknown, options: Record<string, unknown>) { 
    return { 
      schemaState: { 
        state: 'finished', 
        schemaId: options.schema.issuerId + '/resources/schema-id',
        schema: options.schema 
      }, 
      registrationMetadata: {}, 
      schemaMetadata: {} 
    }; 
  }
  async getCredentialDefinition() { return { credentialDefinition: {}, credentialDefinitionId: 'mock-cred-def-id', resolutionMetadata: {}, credentialDefinitionMetadata: {} }; }
  async registerCredentialDefinition(agentContext: unknown, options: Record<string, unknown>) { 
    return { 
      credentialDefinitionState: { 
        state: 'finished', 
        credentialDefinitionId: 'did:cheqd:testnet:123/resources/456',
        credentialDefinition: options.credentialDefinition 
      }, 
      registrationMetadata: {}, 
      credentialDefinitionMetadata: {} 
    }; 
  }
  async getRevocationRegistryDefinition() { return null; }
  async getRevocationStatusList() { return null; }
}

describe('AnonCredsPoUIssuer', () => {
  let agent: Agent;
  let issuer: AnonCredsPoUIssuer;
  const credDefId = 'did:cheqd:testnet:123/resources/456';

  beforeAll(async () => {
    // Setup a minimal agent for testing
    agent = new Agent({
      config: {
        label: 'Test Agent',
        walletConfig: {
          id: 'test-wallet-' + Math.random().toString(36).substring(7),
          key: 'test-key',
          // Askar SQLite storage configuration
          storage: { type: 'sqlite' }, // Uses default in-memory/file handling based on environment
        },
      },
      modules: {
        askar: new AskarModule({ ariesAskar }),
        anoncreds: new AnonCredsModule({
          anoncreds,
          registries: [new MockRegistry() as unknown] as [unknown, ...unknown[]],
        }),
      },
      dependencies: agentDependencies,
    });

    try {
      await agent.initialize();
    } catch (e) {
      // If wallet doesn't exist, create it
      await agent.wallet.create({
        id: agent.config.walletConfig!.id,
        key: agent.config.walletConfig!.key,
      });
      await agent.initialize();
    }
    
    issuer = new AnonCredsPoUIssuer(agent, credDefId);

    // Register the credential definition so it exists for the offer
    try {
      // We need to register a schema first
      const schemaResult = await agent.modules.anoncreds.registerSchema({
        schema: {
          issuerId: 'did:cheqd:testnet:123',
          name: 'test-schema',
          version: '1.0',
          attrNames: ['assetSha256', 'mediaType', 'size', 'timestamp', 'trustPoints', 'evidenceRef', 'riskFlags'],
        },
        options: {},
      });

      if (schemaResult.schemaState.state === 'finished') {
        // Register the Credential Definition
        // Note: We need to make sure options has proof/keys if required by our MockRegistry?
        // Actually Credo generates them before calling the registry.
        const credDefResult = await agent.modules.anoncreds.registerCredentialDefinition({
          credentialDefinition: {
            issuerId: 'did:cheqd:testnet:123',
            schemaId: schemaResult.schemaState.schemaId!,
            tag: 'default',
            type: 'CL',
            value: {
              primary: { n: '123', s: '123', r: {}, rctxt: '123', z: '123' },
            }, 
          },
          options: {},
        });
        
        if (credDefResult.credentialDefinitionState.state === 'finished') {
           // Manually verify records are created? No, Credo should do it.
        }
      }
      
      // Also store the record manually to be sure, since our MockRegistry might not store it in the agent's wallet
      // Actually, the agent's storage is what matters for createCredentialOffer
      // The MockRegistry handles the "ledger" part.
      
      // Mock the repository lookup by manually injecting the record into the repository? 
      // Or better, rely on registerCredentialDefinition saving it to the wallet.
      
      // However, since we are using a MockRegistry, the `registerCredentialDefinition` call will "succeed" 
      // but might not return a valid record that Credo saves correctly if our Mock is too simple.
      
      // Let's make sure our MockRegistry returns a structure that looks like what Credo expects
      // so it proceeds to save the record in the wallet.
      
    } catch (e) {
      console.warn('Failed to setup test data:', e);
    }
  });

  afterAll(async () => {
    await agent.shutdown();
    if (agent.wallet.isProvisioned) {
      await agent.wallet.delete();
    }
  });

  it('should create a credential offer for a PoU credential', async () => {
    // Create a mock PoU credential
    const vc: PoUCredential = {
      '@context': ['https://www.w3.org/2018/credentials/v1'],
      type: ['VerifiableCredential', 'PoUCredential'],
      issuer: 'did:example:issuer',
      issuanceDate: new Date().toISOString(),
      credentialSubject: {
        id: 'did:example:subject',
        assetSha256: 'hash123',
        mediaType: 'image/png',
        size: 1024,
        timestamp: new Date().toISOString(),
        trustPoints: 50,
        riskFlags: ['flag1']
      },
      proof: {}
    };

    // Try to create the offer
    try {
        const offer = await issuer.createOffer(vc);
        expect(offer).toBeDefined();
        // expect(offer.credentialDefinitionId).toBe(credDefId);
        // expect(offer.credentialAttributes).toBeDefined();
        
        console.log('Offer created:', JSON.stringify(offer, null, 2));
    } catch (error: unknown) {
        console.error("Error creating offer in test:", error);
        // If this fails, it confirms the method is missing or we are calling it wrong
        // List available methods on anoncreds module for debugging
        console.log("Available methods on anoncreds module:", Object.keys(agent.modules.anoncreds));
        console.log("Available methods on anoncreds module prototype:", Object.getOwnPropertyNames(Object.getPrototypeOf(agent.modules.anoncreds)));
        throw error;
    }
  });
});
