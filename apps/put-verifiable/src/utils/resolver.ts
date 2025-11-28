/**
 * Shared resolver utility for the webapp
 * This ensures all components use the same resolver instance with all resources
 */

import { createDefaultMockResolver, MockResolver } from '@open-verifiable/mock-registry';

// Create a singleton resolver instance
let resolverInstance: MockResolver | null = null;

/**
 * Get the shared resolver instance
 * This ensures all components use the same resolver with all registered resources
 */
export function getSharedResolver(): MockResolver {
  if (!resolverInstance) {
    resolverInstance = createDefaultMockResolver();
  }
  return resolverInstance;
}

/**
 * Reset the resolver instance (useful for testing)
 */
export function resetResolver(): void {
  resolverInstance = null;
}
