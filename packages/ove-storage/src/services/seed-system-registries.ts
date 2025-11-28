import type { CheqdStudioClient } from '@ove/studio-client';
import { RegistryService } from './registry-service.js';

/**
 * Seed system registries during engine initialization
 * Creates Engine Identity, Plugin, and App registries on Cheqd
 */
export async function seedSystemRegistries(
  studioClient: CheqdStudioClient,
  engineDid: string
): Promise<void> {
  const registryService = new RegistryService(
    studioClient,
    process.env.CHEQD_RESOLVER_URL
  );

  const engineName = process.env.OVE_ENGINE_NAME || 'Open Verifiable Engine';

  // 1. Engine Identity Registry
  // Tracks valid OVE instances in a federated network
  const engineRegistry = await registryService.createRegistry({
    ownerDid: engineDid,
    type: 'engine',
    name: `${engineName} Identity Registry`,
    metadata: {
      description: 'Registry of valid OVE engine instances',
      version: '1.0.0',
      endpoint: process.env.OVE_PUBLIC_ENDPOINT || 'http://localhost:3000'
    }
  });

  // Self-register this engine instance
  await registryService.addEntryToRegistry(
    engineDid,
    engineRegistry.id,
    {
      subjectDid: engineDid,
      metadata: {
        name: engineName,
        version: process.env.npm_package_version || '1.0.0',
        endpoint: process.env.OVE_PUBLIC_ENDPOINT || 'http://localhost:3000',
        status: 'active'
      },
      addedByDid: engineDid,
      status: 'active'
    }
  );

  // 2. Plugin Registry
  // Tracks authorized plugins and external services
  const pluginRegistry = await registryService.createRegistry({
    ownerDid: engineDid,
    type: 'plugin',
    name: `${engineName} Plugin Registry`,
    metadata: {
      description: 'Registry of authorized plugins and ML services',
      version: '1.0.0'
    }
  });

  // 3. App Registry
  // Tracks frontend apps authorized to interact with the engine
  const appRegistry = await registryService.createRegistry({
    ownerDid: engineDid,
    type: 'app',
    name: `${engineName} App Registry`,
    metadata: {
      description: 'Registry of authorized frontend applications',
      version: '1.0.0'
    }
  });

  console.log('✅ System registries seeded on Cheqd:');
  console.log(`   - Engine Identity Registry: ${engineRegistry.id}`);
  console.log(`   - Plugin Registry: ${pluginRegistry.id}`);
  console.log(`   - App Registry: ${appRegistry.id}`);
}

