/**
 * DIDComm client using Open Verifiable ID SDK
 * Browser-compatible with IndexedDB storage
 */

import { createUserAgent as sdkCreateUserAgent } from '@openverifiable/open-verifiable-id-sdk';
import type { UserAgent } from '@openverifiable/open-verifiable-id-sdk';

export class DIDCommSDKClient {
  private agent: UserAgent | null = null;
  private clientDid: string | null = null;
  private serverDid: string | null = null;
  private baseUrl: string;

  constructor(baseUrl: string = 'http://localhost:3000') {
    this.baseUrl = baseUrl;
  }

  /**
   * Initialize the SDK agent with browser storage
   */
  async initialize(): Promise<void> {
    if (this.agent && this.clientDid) {
      return;
    }

    try {
      // Create user agent with browser-compatible storage (IndexedDB)
      const userId = 'put-web-' + Date.now();
      this.agent = await sdkCreateUserAgent(userId);
      
      console.log('✅ SDK agent initialized');

      // Create client DID
      const result = await this.agent.createDID('key', {
        alias: 'put-web-client'
      });
      
      this.clientDid = result.did;
      console.log(`✅ Client DID created: ${this.clientDid}`);

      // Get server DID from backend
      await this.discoverServerDid();
      
    } catch (error) {
      console.error('❌ Failed to initialize DIDComm client:', error);
      throw error;
    }
  }

  /**
   * Discover server's DID
   */
  private async discoverServerDid(): Promise<void> {
    try {
      const response = await fetch(`${this.baseUrl}/didcomm/did`);
      const data = await response.json();
      this.serverDid = data.did;
      console.log(`✅ Server DID discovered: ${this.serverDid}`);
    } catch (error) {
      console.warn('⚠️ Could not discover server DID:', error);
      // Continue without server DID - will fall back to HTTP
    }
  }

  /**
   * Ingest file using DIDComm (if available) or HTTP fallback
   */
  async ingestFile(file: File, entityId: string): Promise<Record<string, unknown>> {
    // If DIDComm is fully initialized, use it
    if (this.agent && this.clientDid && this.serverDid) {
      try {
        return await this.ingestViaDIDComm(file, entityId);
      } catch (error) {
        console.warn('⚠️ DIDComm failed, falling back to HTTP:', error);
      }
    }

    // Fallback to HTTP
    return await this.ingestViaHTTP(file);
  }

  /**
   * Ingest file via DIDComm messaging
   */
  private async ingestViaDIDComm(file: File, entityId: string): Promise<Record<string, unknown>> {
    console.log('📤 Ingesting via DIDComm');
    
    // Convert file to base64 for DIDComm attachment
    const fileData = await file.arrayBuffer();
    const base64Data = btoa(String.fromCharCode(...new Uint8Array(fileData)));

    // Send DIDComm message with file attachment
    const response = await fetch(`${this.baseUrl}/didcomm/message`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: this.clientDid,
        to: this.serverDid,
        message: {
          type: 'https://openverifiable.org/ingest/1.0/request',
          body: {
            entityId,
            filename: file.name,
            mimeType: file.type,
            size: file.size
          },
          attachments: [{
            id: 'file-data',
            media_type: file.type,
            filename: file.name,
            data: {
              base64: base64Data
            }
          }]
        }
      })
    });

    if (!response.ok) {
      throw new Error(`DIDComm ingest failed: ${response.statusText}`);
    }

    return await response.json();
  }

  /**
   * Ingest file via traditional HTTP
   */
  private async ingestViaHTTP(file: File): Promise<Record<string, unknown>> {
    console.log('📤 Ingesting via HTTP');
    
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(`${this.baseUrl}/ingest`, {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      throw new Error(`HTTP ingest failed: ${response.statusText}`);
    }

    return await response.json();
  }

  /**
   * Get client DID
   */
  getClientDid(): string | null {
    return this.clientDid;
  }

  /**
   * Get server DID
   */
  getServerDid(): string | null {
    return this.serverDid;
  }

  /**
   * Check if DIDComm is ready
   */
  isReady(): boolean {
    return this.agent !== null && this.clientDid !== null && this.serverDid !== null;
  }
}

// Singleton instance
let didcommClient: DIDCommSDKClient | null = null;

export function getDIDCommClient(baseUrl?: string): DIDCommSDKClient {
  if (!didcommClient) {
    didcommClient = new DIDCommSDKClient(baseUrl);
  }
  return didcommClient;
}

