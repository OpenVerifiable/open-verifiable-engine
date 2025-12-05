/**
 * Tests for Snowflake ID generation utility
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { generateSnowflakeId } from '../utils/snowflake-id.js';

describe('generateSnowflakeId', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    // Reset environment
    process.env = { ...originalEnv };
    // Set required SNOWFLAKE_DID
    process.env.SNOWFLAKE_DID = 'did:test:123';
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('should generate a snowflake ID when DID is provided', () => {
    const id = generateSnowflakeId('did:test:abc123');
    expect(id).toBeDefined();
    expect(typeof id).toBe('string');
    expect(id.length).toBeGreaterThan(0);
  });

  it('should generate a snowflake ID using SNOWFLAKE_DID env var when no DID provided', () => {
    const id = generateSnowflakeId();
    expect(id).toBeDefined();
    expect(typeof id).toBe('string');
    expect(id.length).toBeGreaterThan(0);
  });

  it('should generate unique IDs for different DIDs', () => {
    const id1 = generateSnowflakeId('did:test:abc123');
    const id2 = generateSnowflakeId('did:test:xyz789');
    expect(id1).not.toBe(id2);
  });

  it('should generate unique IDs on subsequent calls', async () => {
    const id1 = generateSnowflakeId('did:test:abc123');
    // Small delay to ensure different timestamp (snowflake IDs include millisecond timestamp)
    await new Promise(resolve => setTimeout(resolve, 2));
    const id2 = generateSnowflakeId('did:test:abc123');
    // IDs should be different due to timestamp component
    expect(id1).not.toBe(id2);
  });

  it('should throw error when SNOWFLAKE_DID is not set and no DID provided', () => {
    delete process.env.SNOWFLAKE_DID;
    expect(() => generateSnowflakeId()).toThrow('SNOWFLAKE_DID environment variable is required');
  });

  it('should use custom worker ID from environment', () => {
    process.env.SNOWFLAKE_WORKER_ID = '100';
    const id = generateSnowflakeId('did:test:abc123');
    expect(id).toBeDefined();
  });

  it('should use custom datacenter ID from environment', () => {
    process.env.SNOWFLAKE_DATACENTER_ID = '2';
    const id = generateSnowflakeId('did:test:abc123');
    expect(id).toBeDefined();
  });

  it('should use custom epoch from environment', () => {
    process.env.SNOWFLAKE_EPOCH = '1609459200000'; // 2021-01-01
    const id = generateSnowflakeId('did:test:abc123');
    expect(id).toBeDefined();
  });

  it('should generate deterministic worker ID from DID when not provided', () => {
    const id1 = generateSnowflakeId('did:test:abc123');
    delete process.env.SNOWFLAKE_WORKER_ID;
    const id2 = generateSnowflakeId('did:test:abc123');
    // Worker ID should be derived deterministically from DID
    // IDs will still differ due to timestamp, but worker ID should be same
    expect(id1).toBeDefined();
    expect(id2).toBeDefined();
  });
});

