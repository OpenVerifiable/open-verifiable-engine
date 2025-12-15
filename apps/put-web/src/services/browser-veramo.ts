/**
 * Browser-compatible Veramo agent
 * Following ov-public-utility-tool's proven pattern
 * Uses in-memory storage (no database needed)
 */

import { createAgent, TAgent } from '@veramo/core';
import { DIDManager, MemoryDIDStore } from '@veramo/did-manager';
import { KeyManager, MemoryKeyStore, MemoryPrivateKeyStore } from '@veramo/key-manager';
import { KeyManagementSystem } from '@veramo/kms-local';
import { PeerDIDProvider } from '@veramo/did-provider-peer';
import { DIDResolverPlugin } from '@veramo/did-resolver';
import { DIDComm, IDIDComm } from '@veramo/did-comm';
import { Resolver } from 'did-resolver';
import { getResolver as getPeerResolver } from '@veramo/did-provider-peer';
import type { IDIDManager, IKeyManager, IResolver } from '@veramo/core-types';

// Browser-compatible agent type
type BrowserAgent = TAgent<IDIDManager & IKeyManager & IResolver & IDIDComm>;

let browserAgent: BrowserAgent | null = null;

/**
 * Initialize browser-compatible Veramo agent
 * Uses in-memory storage - perfect for browser
 */
export async function getBrowserAgent(): Promise<BrowserAgent> {
  if (browserAgent) {
    return browserAgent;
  }

  try {
    console.log('🔄 Creating browser Veramo agent...');

  // Create resolver for did:peer
  const didResolver = new Resolver({
    ...getPeerResolver(),
  });

    console.log('🔄 Creating DIDComm plugin...');
    let didCommPlugin;
    try {
      didCommPlugin = new DIDComm();
      console.log('✅ DIDComm plugin created');
    } catch (error) {
      console.error('❌ Failed to create DIDComm plugin:', error);
      throw new Error(`Failed to create DIDComm plugin: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }

  // Create agent with in-memory stores
    console.log('🔄 Creating agent with plugins...');
    try {
      browserAgent = createAgent<IDIDManager & IKeyManager & IResolver & IDIDComm>({
    plugins: [
      new KeyManager({
        store: new MemoryKeyStore(),
        kms: {
          local: new KeyManagementSystem(new MemoryPrivateKeyStore()),
        },
      }),
      new DIDManager({
        store: new MemoryDIDStore(),
        defaultProvider: 'did:peer',
        providers: {
          'did:peer': new PeerDIDProvider({
            defaultKms: 'local',
          }),
        },
      }),
      new DIDResolverPlugin({
        resolver: didResolver,
      }),
          didCommPlugin,
    ],
  });

  console.log('✅ Browser Veramo agent initialized');
  return browserAgent;
    } catch (error) {
      console.error('❌ Failed to create agent:', error);
      console.error('Error details:', {
        message: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        error
      });
      throw error;
    }
  } catch (error) {
    console.error('❌ Error creating browser agent:', error);
    throw error;
  }
}

/**
 * Create a did:peer for the browser client
 * Perfect for DIDComm peer-to-peer messaging
 */
export async function createClientDID(): Promise<string> {
  const agent = await getBrowserAgent();
  
  const identifier = await agent.didManagerCreate({
    provider: 'did:peer',
    alias: 'put-web-client-' + Date.now(),
    options: {
      num_algo: 2, // Use method 2 (multikey) - required for PeerDIDProvider
    },
  });

  console.log('✅ Client did:peer created:', identifier.did);
  return identifier.did;
}

/**
 * Sign data with a DID
 */
export async function signWithDID(did: string, data: Record<string, unknown>): Promise<string> {
  const agent = await getBrowserAgent();
  
  // Get the key for this DID
  const identifier = await agent.didManagerGet({ did });
  const key = identifier.keys[0];

  // Sign the data
  const dataString = typeof data === 'string' ? data : JSON.stringify(data);
  const signature = await agent.keyManagerSign({
    keyRef: key.kid,
    data: dataString,
  });

  return signature;
}

/**
 * Browser-compatible DIDComm client
 * Uses Veramo directly (no full SDK needed in browser)
 */
export class BrowserDIDCommClient {
  private agent: BrowserAgent | null = null;
  private clientDid: string | null = null;
  private clientAlias: string | null = null;
  private serverDid: string | null = null;
  private baseUrl: string;
  private relationshipEstablished: boolean = false;
  private initializingPromise: Promise<void> | null = null;

  constructor(baseUrl: string = 'http://localhost:3000') {
    this.baseUrl = baseUrl;
  }

  async initialize(): Promise<void> {
    if (this.agent && this.clientDid) {
      console.log('✅ DIDComm client already initialized');
      return;
    }

    if (this.initializingPromise) {
      await this.initializingPromise;
      return;
    }

    this.initializingPromise = (async () => {
      try {
        console.log('🔄 Getting browser agent...');
      // Get browser-compatible agent
      this.agent = await getBrowserAgent();
        console.log('✅ Browser agent obtained');
      
        console.log('🔄 Creating client DID...');
      // Create client DID
    this.clientDid = await createClientDID();
      this.clientAlias = `put-web-client-${Date.now()}`;
        console.log('✅ Client DID created:', this.clientDid);

      // Discover server DID
        console.log('🔄 Discovering server DID...');
      try {
        const response = await fetch(`${this.baseUrl}/health`);
          if (!response.ok) {
            throw new Error(`Health check failed: ${response.status}`);
          }
        const data = await response.json();
        this.serverDid = data.did;
          if (!this.serverDid) {
            throw new Error('Server DID not found in health response');
          }
        console.log('✅ Server DID discovered:', this.serverDid);
          
          // Import server DID into agent so we can encrypt messages to it
          console.log('🔄 Importing server DID into agent...');
          try {
            await this.agent.didManagerImport({
              did: this.serverDid,
              provider: 'did:peer',
              alias: 'server-cloud',
              keys: [], // Peer DIDs are self-describing, keys are in the DID itself
              services: [],
            });
            console.log('✅ Server DID imported into agent');
          } catch (importError: unknown) {
            // If DID already exists, that's fine
            if (importError.message?.includes('UNIQUE') || importError.message?.includes('already')) {
              console.log('✅ Server DID already imported');
            } else {
              console.warn('⚠️ Could not import server DID (may still work):', importError.message);
            }
          }
          
          // Register client DID with server via HTTP (so server can decrypt our messages)
          console.log('🔄 Registering client DID with server...');
          try {
            const registerResponse = await fetch(`${this.baseUrl}/didcomm/register-peer`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                peerDid: this.clientDid,
              alias: this.clientAlias ?? 'put-web-client',
              }),
            });
            
            if (registerResponse.ok) {
              console.log('✅ Client DID registered with server');
            } else {
              const errorData = await registerResponse.json().catch(() => ({}));
              // If already registered, that's fine
              if (errorData.message?.includes('already') || registerResponse.status === 409) {
                console.log('✅ Client DID already registered');
              } else {
                console.warn('⚠️ Could not register client DID:', errorData.message || registerResponse.statusText);
              }
            }
          } catch (registerError) {
            console.warn('⚠️ Could not register client DID (will try during relationship init):', registerError);
          }
        } catch (error) {
          console.error('❌ Could not discover server DID:', error);
          throw new Error(`Failed to discover server DID: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
        
        console.log('✅ DIDComm client initialization complete');
      } catch (error) {
        console.error('❌ DIDComm client initialization failed:', error);
        throw error;
      } finally {
        this.initializingPromise = null;
      }

      if (!this.agent || !this.clientDid) {
        throw new Error('DIDComm client initialization incomplete');
      }
    })();

    await this.initializingPromise;
  }

  async ingestFile(file: File, entityId: string, userId?: string | null): Promise<Record<string, unknown>> {
    if (!this.agent || !this.clientDid || !this.serverDid) {
      throw new Error('DIDComm client not initialized');
    }

    // Ensure relationship is established
    await this.ensureRelationship();

    // Prepare headers with optional user ID
    // Backend will use this to fetch customer ID from Logto Management API
    const headers: Record<string, string> = {
      'Content-Type': 'application/didcomm-encrypted+json',
    };
    if (userId) {
      // Send user ID as a custom header - backend will use it to fetch customer ID from Logto
      headers['X-User-Id'] = userId;
      console.log(`[BrowserDIDComm] Sending user ID in header: ${userId}`);
    }

    // Step 1: Request presigned URL via DIDComm
    const presignMessage = {
      type: 'https://openverifiable.org/presign/1.0/request',
      id: `msg-presign-${Date.now()}-${Math.random().toString(36).substring(7)}`,
      from: this.clientDid,
      to: [this.serverDid],
      body: {
        fileName: file.name,
        mimeType: file.type,
        contentLength: file.size,
        expiresIn: 3600,
      },
      created_time: new Date().toISOString(),
    };

    const packedPresignMessage = await this.agent.packDIDCommMessage({
      packing: 'authcrypt',
      message: presignMessage,
    });

    const presignResponse = await fetch(`${this.baseUrl}/didcomm`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ message: packedPresignMessage.message }),
    });

    const presignResponseBody = await this.readResponseBody(presignResponse, 'DIDComm presign failed');
    
    console.log('📥 [Presign Response - Ingest] Full response body:', JSON.stringify(presignResponseBody, null, 2));
    
    if (presignResponseBody.status === 'error') {
      throw new Error(presignResponseBody.error || 'Failed to get presigned URL');
    }

    const { uploadUrl, objectKey } = presignResponseBody;
    
    if (!uploadUrl || !objectKey) {
      console.error('❌ [Presign Response - Ingest] Missing required fields:', { 
        uploadUrl: uploadUrl || 'MISSING', 
        objectKey: objectKey || 'MISSING', 
        responseBody: presignResponseBody,
        responseKeys: Object.keys(presignResponseBody || {})
      });
      throw new Error(`Presign response incomplete: missing ${!uploadUrl ? 'uploadUrl' : ''} ${!objectKey ? 'objectKey' : ''}`);
    }
    
    console.log('✅ [Presign Response - Ingest] Got uploadUrl and objectKey:', { uploadUrl, objectKey });

    // Step 2: Upload file directly to S3 using presigned URL
    const uploadXhr = new XMLHttpRequest();
    
    await new Promise<void>((resolve, reject) => {
      uploadXhr.addEventListener('load', () => {
        if (uploadXhr.status >= 200 && uploadXhr.status < 300) {
          resolve();
        } else {
          reject(new Error(`S3 upload failed: ${uploadXhr.status}`));
        }
      });
      uploadXhr.addEventListener('error', () => reject(new Error('S3 upload network error')));
      uploadXhr.addEventListener('timeout', () => reject(new Error('S3 upload timeout')));
      
      uploadXhr.open('PUT', uploadUrl);
      uploadXhr.setRequestHeader('Content-Type', file.type);
      uploadXhr.timeout = 300000; // 5 minute timeout for large files
      uploadXhr.send(file);
    });

    // Step 3: Send ingest request with objectKey via DIDComm
    const ingestMessage = {
      type: 'https://openverifiable.org/ingest/1.0/request',
      id: `msg-ingest-${Date.now()}-${Math.random().toString(36).substring(7)}`,
      from: this.clientDid,
      to: [this.serverDid],
      body: {
        objectKey, // Use S3 object key instead of base64 file
        filename: file.name,
        mimeType: file.type,
        size: file.size,
        entityId,
      },
      created_time: new Date().toISOString(),
    };

    const packedIngestMessage = await this.agent.packDIDCommMessage({
      packing: 'authcrypt',
      message: ingestMessage,
    });

    const response = await fetch(`${this.baseUrl}/didcomm`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ message: packedIngestMessage.message }),
    });

    const responseBody = await this.readResponseBody(response, 'DIDComm upload failed');
    
    if (responseBody.status === 'error') {
      throw new Error(responseBody.error || 'Upload failed');
  }

    return responseBody;
  }

  /**
   * Verify a hash via DIDComm
   */
  async verifyHash(hash: string): Promise<Record<string, unknown>> {
    if (!this.agent || !this.clientDid || !this.serverDid) {
      throw new Error('DIDComm client not initialized');
    }

    // Ensure relationship is established
    await this.ensureRelationship();

    // Create verify request message
    const message = {
      type: 'https://openverifiable.org/verify/1.0/request',
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(7)}`,
      from: this.clientDid,
      to: [this.serverDid],
      body: {
        hash,
      },
      created_time: new Date().toISOString(),
    };

    // Pack the message
    const packedMessage = await this.agent.packDIDCommMessage({
      packing: 'authcrypt',
      message,
    });

    // Send to server
    const response = await fetch(`${this.baseUrl}/didcomm`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/didcomm-encrypted+json',
      },
      body: JSON.stringify({ message: packedMessage.message }),
    });

    const responseBody = await this.readResponseBody(response, 'DIDComm verify failed');
    
    if (!responseBody.found && !responseBody.analyzed) {
      throw new Error(responseBody.error || 'Hash not found');
    }

    // Transform response to match expected format
    if (responseBody.found && responseBody.record) {
      return {
        found: true,
        analyzed: false,
        assetHash: responseBody.record.assetHash,
        entityId: responseBody.record.entityId,
        pouVcId: responseBody.record.pouVcId,
        c2paPresent: responseBody.record.c2paPresent,
        c2paSummary: responseBody.record.c2paSummary,
        metadata: responseBody.record.metadata,
        flags: responseBody.record.flags || [],
        encrypted: responseBody.record.encrypted,
      };
    } else {
      // Analysis result
      return {
        found: false,
        analyzed: true,
        assetHash: responseBody.assetHash,
        c2paPresent: responseBody.c2paPresent || false,
        c2paSummary: responseBody.c2paSummary,
        metadata: responseBody.metadata,
        flags: responseBody.flags || [],
        trustPoints: responseBody.trustPoints,
        formatSupport: responseBody.formatSupport,
      };
    }
  }

  /**
   * Verify a file via DIDComm (uploads file to S3, checks if exists, analyzes if not)
   */
  async verifyFile(file: File, userId?: string | null): Promise<Record<string, unknown>> {
    if (!this.agent || !this.clientDid || !this.serverDid) {
      throw new Error('DIDComm client not initialized');
    }

    // Ensure relationship is established
    await this.ensureRelationship();

    // Prepare headers with optional user ID
    const headers: Record<string, string> = {
      'Content-Type': 'application/didcomm-encrypted+json',
    };
    if (userId) {
      headers['X-User-Id'] = userId;
    }

    // Step 1: Request presigned URL via DIDComm
    const presignMessage = {
      type: 'https://openverifiable.org/presign/1.0/request',
      id: `msg-presign-${Date.now()}-${Math.random().toString(36).substring(7)}`,
      from: this.clientDid,
      to: [this.serverDid],
      body: {
        fileName: file.name,
        mimeType: file.type,
        contentLength: file.size,
        expiresIn: 3600,
      },
      created_time: new Date().toISOString(),
    };

    const packedPresignMessage = await this.agent.packDIDCommMessage({
      packing: 'authcrypt',
      message: presignMessage,
    });

    const presignResponse = await fetch(`${this.baseUrl}/didcomm`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ message: packedPresignMessage.message }),
    });

    const presignResponseBody = await this.readResponseBody(presignResponse, 'DIDComm presign failed');
    
    console.log('📥 [Presign Response - Verify] Full response body:', JSON.stringify(presignResponseBody, null, 2));
    
    if (presignResponseBody.status === 'error') {
      throw new Error(presignResponseBody.error || 'Failed to get presigned URL');
    }

    const { uploadUrl, objectKey } = presignResponseBody;
    
    if (!uploadUrl || !objectKey) {
      console.error('❌ [Presign Response - Verify] Missing required fields:', { 
        uploadUrl: uploadUrl || 'MISSING', 
        objectKey: objectKey || 'MISSING', 
        responseBody: presignResponseBody,
        responseKeys: Object.keys(presignResponseBody || {})
      });
      throw new Error(`Presign response incomplete: missing ${!uploadUrl ? 'uploadUrl' : ''} ${!objectKey ? 'objectKey' : ''}`);
    }
    
    console.log('✅ [Presign Response - Verify] Got uploadUrl and objectKey:', { uploadUrl, objectKey });

    // Step 2: Upload file directly to S3
    const uploadResponse = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': file.type,
      },
      body: file,
    });

    if (!uploadResponse.ok) {
      throw new Error(`S3 upload failed: ${uploadResponse.statusText}`);
    }

    // Step 3: Send objectKey via DIDComm for verification
    const message = {
      type: 'https://openverifiable.org/verify/1.0/request',
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(7)}`,
      from: this.clientDid,
      to: [this.serverDid],
      body: {
        objectKey,
      },
      created_time: new Date().toISOString(),
    };

    // Pack the message
    const packedMessage = await this.agent.packDIDCommMessage({
      packing: 'authcrypt',
      message,
    });

    // Send to server
    const response = await fetch(`${this.baseUrl}/didcomm`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/didcomm-encrypted+json',
      },
      body: JSON.stringify({ message: packedMessage.message }),
    });

    const responseBody = await this.readResponseBody(response, 'DIDComm verify failed');
    
    // Transform response to match expected format
    if (responseBody.found && responseBody.record) {
      return {
        found: true,
        analyzed: false,
        assetHash: responseBody.record.assetHash,
        entityId: responseBody.record.entityId,
        pouVcId: responseBody.record.pouVcId,
        c2paPresent: responseBody.record.c2paPresent,
        c2paSummary: responseBody.record.c2paSummary,
        metadata: responseBody.record.metadata,
        flags: responseBody.record.flags || [],
        encrypted: responseBody.record.encrypted,
      };
    } else if (responseBody.analyzed) {
      // Analysis result
      return {
        found: false,
        analyzed: true,
        assetHash: responseBody.assetHash,
        c2paPresent: responseBody.c2paPresent || false,
        c2paSummary: responseBody.c2paSummary,
        metadata: responseBody.metadata,
        flags: responseBody.flags || [],
        trustPoints: responseBody.trustPoints,
        formatSupport: responseBody.formatSupport,
      };
    } else {
      throw new Error(responseBody.error || 'Verification failed');
    }
  }

  /**
   * Ensure relationship is established with server
   */
  private async ensureRelationship(): Promise<void> {
    if (!this.agent || !this.clientDid || !this.serverDid) {
      throw new Error('DIDComm client not initialized');
    }

    // Skip if relationship already established
    if (this.relationshipEstablished) {
      console.log('✅ Relationship already established, skipping init');
      return;
    }
    const initMessage = {
      type: 'https://openverifiable.org/relationship/1.0/init-request',
      id: `rel-init-${Date.now()}`,
      from: this.clientDid,
      to: [this.serverDid],
      body: {
        requesterDid: this.clientDid,
        requesterAlias: 'put-web-client',
        capabilities: ['upload', 'verify'],
        purpose: 'Establish secure communication channel',
      },
      created_time: new Date().toISOString(),
    };

    // Pack initialization message
    const packedInit = await this.agent.packDIDCommMessage({
      packing: 'authcrypt',
      message: initMessage,
    });

    // Send to server
    const response = await fetch(`${this.baseUrl}/didcomm`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/didcomm-encrypted+json',
      },
      body: JSON.stringify({ message: packedInit.message }),
    });

    if (!response.ok) {
      // Read response body once
      let errorData: Record<string, unknown> = {};
      try {
        const text = await response.text();
        errorData = text ? JSON.parse(text) : {};
      } catch (e) {
        // If parsing fails, use empty object
      }

      // If relationship already exists or is invalid, that's okay - continue
      if (response.status === 400) {
        // Check if it's a recoverable error (relationship might already exist)
        if (errorData.code === 'RELATIONSHIP_REQUIRED' || 
            errorData.code === 'INVALID_MESSAGE_TYPE' ||
            errorData.error?.includes('already') ||
            errorData.error?.includes('exists')) {
          console.log('⚠️ Relationship may already exist, marking as established');
          this.relationshipEstablished = true;
          return;
        }
      }
      
      throw new Error(`Failed to initialize relationship: ${response.status} ${errorData.error || errorData.message || 'Unknown error'}`);
    }

    // Unpack response
    try {
      const responseData = await response.json() as { message: string; status?: string };
      if (responseData.message) {
        try {
          const unpacked = await this.agent.unpackDIDCommMessage({
            message: responseData.message,
          });
          console.log('✅ Relationship established:', unpacked.message.body);
          this.relationshipEstablished = true;
        } catch (unpackError: unknown) {
          const errorMessage = unpackError instanceof Error ? unpackError.message : String(unpackError);
          console.error('❌ Failed to unpack relationship response:', errorMessage);
          console.log('Response data:', responseData);
          // If unpacking fails but we got a 200 response, assume relationship is established
          // (the server accepted it even if we can't unpack the response)
          console.log('⚠️ Assuming relationship established despite unpack error');
          this.relationshipEstablished = true;
        }
      } else if (responseData.status === 'accepted') {
        // Even if no message, if status is accepted, relationship is established
        console.log('✅ Relationship accepted by server');
        this.relationshipEstablished = true;
      } else {
        // If we got a 200 but no message, assume relationship is established
        console.log('✅ Relationship response received (no message to unpack)');
        this.relationshipEstablished = true;
      }
    } catch (parseError: unknown) {
      const errorMessage = parseError instanceof Error ? parseError.message : String(parseError);
      console.error('❌ Failed to parse relationship response:', errorMessage);
      // If we got a 200 response, assume relationship is established
      if (response.ok) {
        console.log('⚠️ Assuming relationship established despite parse error');
        this.relationshipEstablished = true;
      } else {
        throw new Error(`Failed to initialize relationship: ${response.status} ${errorMessage}`);
      }
    }
  }


  /**
   * List user's uploaded content via DIDComm
   */
  async listMyContent(limit: number = 50, offset: number = 0): Promise<Record<string, unknown>> {
    if (!this.agent || !this.clientDid || !this.serverDid) {
      throw new Error('DIDComm client not initialized');
    }

    // Ensure relationship is established
    await this.ensureRelationship();

    // Create DIDComm message
    const message = {
      type: 'https://openverifiable.org/content/1.0/list-request',
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(7)}`,
      from: this.clientDid,
      to: [this.serverDid],
      body: {
        limit,
        offset,
      },
      created_time: new Date().toISOString(),
    };

    // Pack the message
    const packedMessage = await this.agent.packDIDCommMessage({
      packing: 'authcrypt',
      message,
    });

    // Send to server
    const response = await fetch(`${this.baseUrl}/didcomm`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/didcomm-encrypted+json',
        'ngrok-skip-browser-warning': 'true',
      },
      body: JSON.stringify({ message: packedMessage.message }),
    });

    const responseBody = await this.readResponseBody(response, 'DIDComm list content failed');

    if (responseBody.status === 'error') {
      throw new Error(responseBody.error || 'Failed to list content');
    }

    return {
      items: responseBody.items || [],
      total: responseBody.total || 0,
      limit: responseBody.limit || 50,
      offset: responseBody.offset || 0,
    };
  }

  getClientDid(): string | null {
    return this.clientDid;
  }

  isReady(): boolean {
    return this.agent !== null && this.clientDid !== null;
  }

  private isDidCommResponse(response: Response): boolean {
    const contentType = response.headers.get('content-type');
    return typeof contentType === 'string' && contentType.toLowerCase().includes('application/didcomm-encrypted+json');
  }

  private async readResponseBody(response: Response, context: string): Promise<Record<string, unknown>> {
    if (this.isDidCommResponse(response)) {
      return this.unpackDidCommEnvelope(response, context);
    }

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      const message = errorText || response.statusText || 'Unknown error';
      throw new Error(`${context}: ${response.status} ${message}`);
    }

    try {
      return await response.json();
    } catch (error) {
      throw new Error(`${context}: Failed to parse JSON response`);
    }
  }

  private async unpackDidCommEnvelope(response: Response, context: string): Promise<Record<string, unknown>> {
    if (!this.agent) {
      throw new Error('DIDComm client not initialized');
    }

    let payload: { message?: string | Record<string, unknown> };

    try {
      payload = await response.json();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new Error(`${context}: Failed to parse DIDComm response JSON: ${errorMessage}`);
    }

    if (!payload?.message) {
      console.error(`${context}: DIDComm response missing message envelope. Payload:`, payload);
      throw new Error(`${context}: DIDComm response missing message envelope`);
    }

    // Ensure message is a string (it might be an object in some cases)
    let messageString: string;
    if (typeof payload.message === 'string') {
      messageString = payload.message;
    } else if (typeof payload.message === 'object') {
      // If message is an object, it might already be unpacked or in a different format
      console.warn(`${context}: Message is an object, not a string. Attempting to stringify:`, payload.message);
      // Check if it's already an unpacked message
      if (payload.message.body) {
        console.log(`${context}: Message appears to be already unpacked, returning body directly`);
        return payload.message.body;
      }
      // Otherwise, try to stringify it (this shouldn't happen normally)
      messageString = JSON.stringify(payload.message);
    } else {
      throw new Error(`${context}: Message is not a string or object: ${typeof payload.message}`);
    }

    try {
      const unpacked = await this.agent.unpackDIDCommMessage({
        message: messageString,
      });
      
      console.log(`${context}: Unpacked message structure:`, {
        hasMessage: !!unpacked.message,
        messageType: unpacked.message?.type,
        hasBody: !!unpacked.message?.body,
        keys: Object.keys(unpacked),
      });
      
      // Veramo's unpackDIDCommMessage returns different structures depending on version
      // Try to handle both possible structures
      let messageBody: Record<string, unknown> | undefined;
      
      if (unpacked.message?.body) {
        // Standard structure: { message: { type, body, ... } }
        messageBody = unpacked.message.body;
      } else if (unpacked.body) {
        // Alternative structure: { body, ... }
        messageBody = unpacked.body;
      } else if (unpacked.message && typeof unpacked.message === 'object' && !unpacked.message.body) {
        // Message might be the body itself
        messageBody = unpacked.message;
      } else {
        console.error(`${context}: Unpacked message structure unexpected. Unpacked:`, unpacked);
        throw new Error(`${context}: Unpacked message missing body field`);
      }
      
      return messageBody;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`${context}: Failed to unpack DIDComm message:`, errorMessage);
      const messagePreview = typeof messageString === 'string' 
        ? messageString.substring(0, 200) 
        : String(messageString).substring(0, 200);
      console.error('Payload message (first 200 chars):', messagePreview);
      console.error('Full payload:', payload);
      console.error('Error details:', error);
      throw new Error(`${context}: Failed to unpack DIDComm message: ${errorMessage}`);
    }
  }
}

// Singleton instance
let didcommClient: BrowserDIDCommClient | null = null;

export function getDIDCommClient(baseUrl?: string): BrowserDIDCommClient {
  if (!didcommClient) {
    didcommClient = new BrowserDIDCommClient(baseUrl);
  }
  return didcommClient;
}

