/**
 * Utility functions for generating did:key DIDs
 * 
 * Note: did:key is an ephemeral DID method that doesn't require registration.
 * It's perfect for temporary identifiers, test scenarios, and anonymous users.
 * 
 * IMPORTANT: These are simplified implementations for migration from did:ove.
 * For production use, consider using @veramo/did-provider-key or proper did:key libraries.
 * 
 * This file is duplicated from @ove/storage to avoid circular dependencies.
 */

import { createHash, randomBytes } from 'crypto';

/**
 * Generate a deterministic did:key for testing purposes
 * Uses a seed to generate the same DID each time
 */
export function generateTestDidKey(seed: string): string {
  // For test scenarios, we'll use a hash-based approach
  // This generates a deterministic identifier from a seed
  const hash = createHash('sha256').update(seed).digest();
  
  // did:key format: did:key:z{base58btc-encoded-multicodec-prefixed-public-key}
  // For Ed25519: multicodec prefix is 0xed01, then 32 bytes of public key
  // We'll use base64url encoding for simplicity (acceptable for test/ephemeral DIDs)
  const multicodecPrefix = Buffer.from([0xed, 0x01]);
  const keyMaterial = hash.slice(0, 32); // Use first 32 bytes as key material
  const prefixed = Buffer.concat([multicodecPrefix, keyMaterial]);
  
  // Base64url encoding (simplified - acceptable for ephemeral/test DIDs)
  const encoded = prefixed.toString('base64url').replace(/=/g, '').substring(0, 48);
  return `did:key:z${encoded}`;
}

/**
 * Generate a random ephemeral did:key
 * Perfect for anonymous users or one-time use cases
 */
export function generateEphemeralDidKey(): string {
  // Generate random Ed25519 key material (32 bytes)
  const keyMaterial = randomBytes(32);
  
  // did:key format for Ed25519
  const multicodecPrefix = Buffer.from([0xed, 0x01]);
  const prefixed = Buffer.concat([multicodecPrefix, keyMaterial]);
  
  // Base64url encoding (simplified - acceptable for ephemeral DIDs)
  const encoded = prefixed.toString('base64url').replace(/=/g, '').substring(0, 48);
  return `did:key:z${encoded}`;
}

/**
 * Generate a deterministic did:key from a user ID
 * Useful for converting user IDs to DIDs without external resolution
 */
export function generateDidKeyFromUserId(userId: string): string {
  return generateTestDidKey(`user:${userId}`);
}

/**
 * Generate anonymous did:key (deterministic for consistency)
 */
export function generateAnonymousDidKey(): string {
  // Use a fixed seed for anonymous so it's consistent across requests
  return generateTestDidKey('anonymous');
}


