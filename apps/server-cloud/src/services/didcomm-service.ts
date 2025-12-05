/**
 * DIDComm service - Initializes and manages DIDComm for the server
 */
import { createDIDCommAgentPostgres, DIDCommManager } from '@openverifiable/open-verifiable-id-sdk';
import { getPersistentKMSKey } from '../utils/kms-key.js';
import type { DataSource } from 'typeorm';

export class DIDCommService {
  private manager: DIDCommManager | null = null;
  private serviceDid: string = '';
  private agentWrapper: ReturnType<typeof createDIDCommAgentPostgres> | null = null;

  constructor(private dbConnection: DataSource) {
    // Service initialization with shared Postgres connection
  }

  async initialize(): Promise<{ manager: DIDCommManager; serviceDid: string }> {
    if (this.manager && this.serviceDid) {
      return { manager: this.manager, serviceDid: this.serviceDid };
    }

    // Generate or use existing KMS secret key
    const kmsSecretKey = getPersistentKMSKey();

    // Create DIDComm agent with Postgres connection
    this.agentWrapper = createDIDCommAgentPostgres({
      dbConnection: this.dbConnection,
      kmsSecretKey,
    });

    // Create manager
    this.manager = new DIDCommManager(this.agentWrapper);

    // Initialize manager
    await this.manager.initialize();

    // Get or create service DID
    this.serviceDid = await this.manager.getOrCreateServiceDID('server-cloud');

    // Verify the service DID is available in Veramo agent
    const agent = this.agentWrapper.agent;
    try {
      const serviceIdentifier = await agent.didManagerGet({ did: this.serviceDid });
      console.log(`✅ Service DID verified in Veramo agent with ${serviceIdentifier.keys.length} keys`);
      
      // Verify X25519 key is present (required for decryption)
      const x25519Key = serviceIdentifier.keys.find(k => k.type === 'X25519');
      if (!x25519Key) {
        console.warn(`⚠️ Service DID missing X25519 key! This may prevent decryption.`);
      } else {
        console.log(`✅ Service DID has X25519 encryption key: ${x25519Key.kid}`);
      }
    } catch (verifyError: unknown) {
      const errorMessage = verifyError instanceof Error ? verifyError.message : String(verifyError);
      console.error(`❌ Failed to verify service DID in Veramo agent: ${errorMessage}`);
      // Try to find by alias as fallback
      try {
        const foundByAlias = await agent.didManagerFind({ alias: 'server-cloud' });
        if (foundByAlias.length > 0) {
          console.log(`✅ Found service DID by alias: ${foundByAlias[0].did}`);
          this.serviceDid = foundByAlias[0].did;
        }
      } catch (aliasError) {
        console.error(`❌ Failed to find service DID by alias: ${aliasError}`);
      }
    }

    console.log(`✅ DIDComm service initialized with DID: ${this.serviceDid}`);

    return { manager: this.manager, serviceDid: this.serviceDid };
  }

  getManager(): DIDCommManager | null {
    return this.manager;
  }

  /**
   * Get the underlying Veramo agent for direct DIDComm operations
   * This allows using Veramo's packDIDCommMessage/unpackDIDCommMessage directly
   * for better compatibility with browser Veramo clients
   */
  getAgent() {
    if (!this.agentWrapper) {
      throw new Error('DIDComm service not initialized. Call initialize() first.');
    }
    return this.agentWrapper.agent;
  }

  getServiceDID(): string {
    return this.serviceDid;
  }

  async shutdown(): Promise<void> {
    if (this.manager) {
      await this.manager.shutdown();
      this.manager = null;
    }
  }
}
