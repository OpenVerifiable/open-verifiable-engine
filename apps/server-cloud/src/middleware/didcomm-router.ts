/**
 * DIDComm Message Router
 * 
 * Routes unpacked DIDComm messages to appropriate handlers based on message type
 */
import type { FastifyRequest, FastifyReply } from 'fastify';
import type { DIDCommData } from './didcomm.js';
import type { Engine } from '@ove/engine-core';
import type { DIDCommManager } from '@openverifiable/open-verifiable-id-sdk';
import type { PostgresAdapter, S3Adapter, IndexService } from '@ove/storage';

export interface DIDCommRouterDependencies {
  engine: Engine;
  didcommManager: DIDCommManager;
  db: PostgresAdapter;
  s3: S3Adapter;
  uploadMetadata: Map<string, any>;
  indexService: IndexService;
}

export type MessageHandler = (
  data: DIDCommData,
  req: FastifyRequest,
  reply: FastifyReply,
  deps: DIDCommRouterDependencies
) => Promise<{ message: string } | { error: string; code: string; [key: string]: unknown }>;

/**
 * Message Router Registry
 * Maps message types to their handlers
 */
export class DIDCommMessageRouter {
  private handlers: Map<string, MessageHandler> = new Map();
  private deps: DIDCommRouterDependencies;

  constructor(deps: DIDCommRouterDependencies) {
    this.deps = deps;
  }

  /**
   * Register a message handler
   */
  register(messageType: string, handler: MessageHandler): void {
    this.handlers.set(messageType, handler);
  }

  /**
   * Route a message to its handler
   */
  async route(
    data: DIDCommData,
    req: FastifyRequest,
    reply: FastifyReply
  ): Promise<{ message: string } | { error: string; code: string; [key: string]: unknown }> {
    const { messageType } = data;

    // Find handler for this message type
    const handler = this.handlers.get(messageType);

    if (!handler) {
      throw new Error(`No handler registered for message type: ${messageType}`);
    }

    return handler(data, req, reply, this.deps);
  }

  /**
   * Check if message type should be handled by Credo (Aries protocol)
   */
  isCredoMessage(messageType: string): boolean {
    return (
      messageType.includes('didcomm.org/') || // Standard DIDComm protocols
      messageType.includes('didexchange') ||
      messageType.includes('issue-credential') ||
      messageType.includes('present-proof') ||
      messageType.includes('messagepickup')
    );
  }
}

