import { LogtoApiClient } from './logto-api.js';
import { DockerUtils } from './docker-utils.js';
import type { Resource, Scope, Role } from './types.js';

// Scope definitions
const TESTNET_SCOPES_NAMES = [
  'create:did:testnet', 'list:did:testnet', 'update:did:testnet', 'deactivate:did:testnet',
  'import:did:testnet', 'export:did:testnet', 'issue:credential:testnet', 'list:credential:testnet',
  'revoke:credential:testnet', 'suspend:credential:testnet', 'reinstate:credential:testnet',
  'update:credential:testnet', 'create-encrypted:credential-status:testnet',
  'create-unencrypted:credential-status:testnet', 'publish:credential-status:testnet',
  'update-encrypted:credential-status:testnet', 'update-unencrypted:credential-status:testnet',
  'list:credential-status:testnet', 'create:resource:testnet', 'list:resource:testnet',
  'issue-accreditation:trust-registry:testnet', 'verify-accreditation:trust-registry:testnet',
  'revoke-accreditation:trust-registry:testnet', 'suspend-accreditation:trust-registry:testnet',
  'reinstate-accreditation:trust-registry:testnet', 'list-accreditation:trust-registry:testnet',
  'list:event:testnet', 'list:providers:testnet', 'configure:providers:testnet', 'delete:providers:testnet',
];

const MAINNET_SCOPES_NAMES = [
  'create:did:mainnet', 'list:did:mainnet', 'update:did:mainnet', 'deactivate:did:mainnet',
  'import:did:mainnet', 'export:did:mainnet', 'issue:credential:mainnet', 'list:credential:mainnet',
  'revoke:credential:mainnet', 'suspend:credential:mainnet', 'reinstate:credential:mainnet',
  'update:credential:mainnet', 'create-encrypted:credential-status:mainnet',
  'create-unencrypted:credential-status:mainnet', 'publish:credential-status:mainnet',
  'update-encrypted:credential-status:mainnet', 'update-unencrypted:credential-status:mainnet',
  'list:credential-status:mainnet', 'create:resource:mainnet', 'list:resource:mainnet',
  'issue-accreditation:trust-registry:mainnet', 'verify-accreditation:trust-registry:mainnet',
  'revoke-accreditation:trust-registry:mainnet', 'suspend-accreditation:trust-registry:mainnet',
  'reinstate-accreditation:trust-registry:mainnet', 'list-accreditation:trust-registry:mainnet',
  'list:event:mainnet', 'list:providers:mainnet', 'configure:providers:mainnet', 'delete:providers:mainnet',
];

const COMMON_SCOPES_NAMES = [
  'check:credential-status', 'verify:presentation', 'create:presentation', 'create:key',
  'import:key', 'read:key', 'list:key', 'read:account', 'create:account', 'admin:swagger',
];

const ADMIN_SCOPES_NAMES = [
  'admin:subscription:create', 'admin:subscription:list', 'admin:subscription:update',
  'admin:subscription:cancel', 'admin:subscription:resume', 'admin:subscription:get',
  'admin:price:list', 'admin:product:list', 'admin:product:get', 'admin:api-key:create',
  'admin:api-key:update', 'admin:api-key:revoke', 'admin:api-key:get', 'admin:api-key:list',
  'admin:organisation:update', 'admin:organisation:get',
];

export const ALL_SCOPES_NAMES = [
  ...TESTNET_SCOPES_NAMES,
  ...MAINNET_SCOPES_NAMES,
  ...COMMON_SCOPES_NAMES,
  ...ADMIN_SCOPES_NAMES,
];

export { TESTNET_SCOPES_NAMES, MAINNET_SCOPES_NAMES, COMMON_SCOPES_NAMES, ADMIN_SCOPES_NAMES };

/**
 * Create API Resource for Studio
 * Replaces create_api_resource from logto-resources-lib.sh
 */
export async function createApiResource(
  apiClient: LogtoApiClient,
  backendUrl?: string
): Promise<string> {
  const resourceIndicator = backendUrl || 'http://localhost:3000';

  if (backendUrl) {
    console.error(`✅ Using ngrok backend URL: ${backendUrl}`);
  }

  console.error('Creating Studio API Resource...');

  let resourceId: string | null = null;

  try {
    const resourceResponse = await apiClient.post<Resource>('/resources', {
      name: 'Cheqd Studio API',
      indicator: resourceIndicator,
      accessTokenTtl: 3600,
    });

    resourceId = resourceResponse.id || null;
  } catch (error) {
    // Resource may already exist
  }

  // If creation failed, find existing
  if (!resourceId) {
    console.error('  [DEBUG] Resource creation returned empty ID, checking if it already exists...');
    const resourcesList = await apiClient.get<Resource[]>('/resources');
    const existing = resourcesList.find((r) => r.indicator === resourceIndicator);
    if (existing) {
      resourceId = existing.id;
      console.error(`  ✅ Found existing resource with ID: ${resourceId}`);
    }
  }

  if (resourceId) {
    console.error(`✅ Studio API Resource ID: ${resourceId}`);
    console.error(`  [DEBUG] Resource indicator: ${resourceIndicator}`);
  } else {
    console.error('⚠️  Studio API Resource configuration failed');
  }

  return resourceId || '';
}

/**
 * Create scopes for a resource
 * Replaces create_scopes from logto-resources-lib.sh
 */
export async function createScopes(
  apiClient: LogtoApiClient,
  resourceId: string
): Promise<string> {
  if (!resourceId || resourceId === 'null') {
    throw new Error('Cannot create scopes: Resource ID is missing');
  }

  // Create 'all' scope
  console.error("Ensuring 'all' scope exists...");
  let scopeId: string | null = null;

  try {
    const scopeResponse = await apiClient.post<Scope>(`/resources/${resourceId}/scopes`, {
      name: 'all',
      description: 'Full access to Cheqd Studio',
    });
    scopeId = scopeResponse.id || null;
  } catch (error) {
    // Scope may already exist
  }

  if (!scopeId) {
    console.error('  [DEBUG] Scope creation returned empty ID, checking if it already exists...');
    const scopesList = await apiClient.get<Scope[]>(`/resources/${resourceId}/scopes`);
    const existing = scopesList.find((s) => s.name === 'all');
    if (existing) {
      scopeId = existing.id;
      console.error(`  ✅ Found existing scope with ID: ${scopeId}`);
    } else {
      console.error("  ⚠️  Could not find or create 'all' scope");
    }
  } else {
    console.error(`  ✅ Scope created with ID: ${scopeId}`);
  }

  // Create Granular Scopes
  console.error('Ensuring granular scopes exist...');
  const existingScopes = await apiClient.get<Scope[]>(`/resources/${resourceId}/scopes`);

  let createdCount = 0;
  let existingCount = 0;
  let failedCount = 0;

  for (const scopeName of ALL_SCOPES_NAMES) {
    const exists = existingScopes.find((s) => s.name === scopeName);

    if (!exists) {
      console.error(`  → Creating scope '${scopeName}'...`);
      try {
        const scopeRes = await apiClient.post<Scope>(`/resources/${resourceId}/scopes`, {
          name: scopeName,
          description: `Access to ${scopeName}`,
        });

        if (scopeRes.id && scopeRes.id !== 'null') {
          createdCount++;
          console.error(`  ✅ Created scope '${scopeName}' with ID: ${scopeRes.id}`);
        } else {
          failedCount++;
          console.error(`  ⚠️  Failed to create scope '${scopeName}'`);
        }
      } catch (error) {
        failedCount++;
        console.error(`  ⚠️  Failed to create scope '${scopeName}': ${error}`);
      }
    } else {
      existingCount++;
    }
  }

  console.error(
    `  ✅ Granular scopes configured (created: ${createdCount}, existing: ${existingCount}, failed: ${failedCount})`
  );

  if (failedCount > 0) {
    console.error(`  ⚠️  WARNING: ${failedCount} scopes failed to create. Scope assignment may be incomplete.`);
  }

  return scopeId || '';
}

/**
 * Create Studio Access Role
 * Replaces create_studio_access_role from logto-resources-lib.sh
 */
export async function createStudioAccessRole(
  apiClient: LogtoApiClient,
  resourceId: string,
  studioAppId?: string,
  backendAppId?: string
): Promise<string> {
  if (!resourceId || resourceId === 'null') {
    throw new Error('Cannot create role: Resource ID is missing');
  }

  // Get the 'all' scope ID
  const scopesList = await apiClient.get<Scope[]>(`/resources/${resourceId}/scopes`);
  const allScope = scopesList.find((s) => s.name === 'all');
  const scopeId = allScope?.id;

  // Create Role
  console.error('Ensuring Studio Access Role exists...');
  let roleId: string | null = null;

  try {
    const roleResponse = await apiClient.post<Role>('/roles', {
      name: 'Cheqd Studio Access',
      description: 'Access to Cheqd Studio API',
      type: 'MachineToMachine',
    });
    roleId = roleResponse.id || null;
  } catch (error) {
    // Role may already exist
  }

  if (!roleId) {
    console.error('  [DEBUG] Role creation returned empty ID, checking if it already exists...');
    const rolesList = await apiClient.get<Role[]>('/roles');
    const existing = rolesList.find((r) => r.name === 'Cheqd Studio Access');
    if (existing) {
      roleId = existing.id;
      console.error(`  ✅ Found existing role with ID: ${roleId}`);
    } else {
      console.error("  ⚠️  Could not find or create 'Cheqd Studio Access' role");
    }
  } else {
    console.error(`  ✅ Role created with ID: ${roleId}`);
  }

  if (roleId) {
    console.error(`✅ Role ID: ${roleId}`);

    // Assign Scope to Role
    if (scopeId) {
      console.error(`Assigning scope (${scopeId}) to role (${roleId})...`);
      try {
        await apiClient.post(`/roles/${roleId}/scopes`, { scopeIds: [scopeId] });
        console.error('  ✅ Scope assigned to role');
      } catch (error) {
        console.error(`  ⚠️  Scope assignment failed: ${error}`);
      }
    }

    // Assign Role to Studio App
    if (studioAppId && studioAppId !== 'null') {
      console.error(`Assigning role (${roleId}) to Studio App (${studioAppId})...`);

      // Find Management API role
      const allRoles = await apiClient.get<Role[]>('/roles');
      const mapiRole = allRoles.find((r) => r.name === 'Logto Management API access') ||
        allRoles.find((r) => r.name?.includes('Management API'));

      const roleIds = [roleId];
      if (mapiRole?.id) {
        console.error(`  [DEBUG] Found Management API role: ${mapiRole.id}`);
        roleIds.push(mapiRole.id);
      }

      try {
        await apiClient.put(`/applications/${studioAppId}/roles`, { roleIds });
        console.error('  ✅ Roles assigned to Studio App');
      } catch (error) {
        console.error(`  ⚠️  Role assignment failed: ${error}`);
      }
    }

    // Assign Management API Role to Backend App
    if (backendAppId && backendAppId !== 'null') {
      console.error(`Assigning Management API role to Backend App (${backendAppId})...`);

      const allRoles = await apiClient.get<Role[]>('/roles');
      const mapiRole = allRoles.find((r) => r.name === 'Logto Management API access') ||
        allRoles.find((r) => r.name?.includes('Management API'));

      if (mapiRole?.id) {
        try {
          await apiClient.put(`/applications/${backendAppId}/roles`, { roleIds: [mapiRole.id] });
          console.error('  ✅ Management API role assigned to Backend App');
        } catch (error) {
          console.error(`  ⚠️  Role assignment failed: ${error}`);
        }
      }
    }
  }

  return roleId || '';
}







