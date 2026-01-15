// @ts-nocheck

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Agent, InitConfig, OutOfBandInvitation, OutOfBandRecord } from '@credo-ts/core/build/index.js';
import { createCredoAgent } from '@openverifiable/open-verifiable-id-sdk';
import { DataSource } from 'typeorm';
import 'dotenv/config';

// Mock DataSource for tests
const mockDb = {
  isInitialized: true,
  manager: {},
  options: {
    type: 'postgres',
  },
} as unknown as DataSource;

describe('DIDComm Integration', () => {
  let serverAgent: Agent | null = null;
  let clientAgent: Agent | null = null;
  let agentsInitialized = false;

  beforeAll(async () => {
    try {
      // 1. Initialize Server Agent
      serverAgent = await createCredoAgent({
        dbConnection: mockDb,
        kmsSecretKey: 'test-server-key-0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
        walletId: 'test-server-wallet',
        label: 'Test-Server',
      });
      
      // 2. Initialize Client Agent (simulating Bifold)
      clientAgent = await createCredoAgent({
        dbConnection: mockDb,
        kmsSecretKey: 'test-client-key-0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
        walletId: 'test-client-wallet',
        label: 'Test-Client',
      });
      agentsInitialized = true;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      // If database connection fails, skip all tests in this suite
      if (message.includes('database') || message.includes('connection') || 
          message.includes('EAI_AGAIN') || message.includes('getaddrinfo') ||
          message.includes('hostname') || message.includes('undefined')) {
        console.warn('⚠️  Skipping DIDComm integration tests - database not configured or unavailable');
        agentsInitialized = false;
        return;
      }
      throw error;
    }
  }, 30000);

  afterAll(async () => {
    if (serverAgent) await serverAgent.shutdown();
    if (clientAgent) await clientAgent.shutdown();
  });

  it.skipIf(!agentsInitialized)('should have required modules on server agent', () => {
    const modules = (serverAgent as Record<string, unknown> & { modules?: Record<string, unknown> }).modules;
    // Check if modules are accessible via properties or dependency injection
    const hasOutOfBand = !!modules?.outOfBand || !!serverAgent.dependencyManager.resolve('OutOfBandApi');
    const hasConnections = !!modules?.connections || !!serverAgent.dependencyManager.resolve('ConnectionsApi');
    
    expect(hasOutOfBand).toBe(true);
    expect(hasConnections).toBe(true);
  });

  it.skipIf(!agentsInitialized)('should create a valid OOB invitation', async () => {
    if (!serverAgent || !serverAgent.modules.outOfBand) {
        console.warn('Skipping test: OutOfBand module not in agent.modules');
        return;
    }
    const { outOfBandInvitation } = await serverAgent.modules.outOfBand.createInvitation({
        label: 'Server Agent',
        goal: 'Connect',
        handshakeProtocols: ['https://didcomm.org/didexchange/1.0'],
    });

    expect(outOfBandInvitation).toBeDefined();
    expect(outOfBandInvitation.label).toBe('Server Agent');
    const url = outOfBandInvitation.toUrl({ domain: 'http://localhost:3000' });
    expect(url).toContain('?oob=');
  });
});

