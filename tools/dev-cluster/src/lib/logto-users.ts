import { LogtoApiClient } from './logto-api.js';
import { VaultClient } from './vault-client.js';
import { DockerUtils } from './docker-utils.js';
import type { User, Role, Scope } from './types.js';
import { TESTNET_SCOPES_NAMES, MAINNET_SCOPES_NAMES, COMMON_SCOPES_NAMES } from './logto-resources.js';

/**
 * Get role ID by name, with retries
 * Replaces get_role_id_by_name from logto-users-lib.sh
 */
async function getRoleIdByName(
  apiClient: LogtoApiClient,
  roleName: string,
  rolesList?: Role[]
): Promise<string | null> {
  // Try from cached list first
  if (rolesList) {
    const role = rolesList.find((r) => r.name === roleName);
    if (role?.id) return role.id;
  }

  // Fetch fresh list
  console.error(`  [DEBUG] Role '${roleName}' not found in cached list, fetching fresh list...`);
  const freshRoles = await apiClient.get<Role[]>('/roles?type=User');
  const role = freshRoles.find((r) => r.name === roleName);
  
  if (role?.id) {
    console.error(`  [DEBUG] Found role '${roleName}' with ID: ${role.id}`);
    return role.id;
  }

  console.error(`  [DEBUG] Role '${roleName}' still not found.`);
  return null;
}

/**
 * Create Admin User (to bootstrap Studio account via webhook)
 * Replaces create_admin_user from logto-users-lib.sh
 */
export async function createAdminUser(
  apiClient: LogtoApiClient,
  adminUsername: string = process.env.LOGTO_ADMIN_USERNAME || 'admin',
  adminPassword: string = process.env.LOGTO_ADMIN_PASSWORD || 'admin123'
): Promise<string> {
  console.error('Creating Admin User...');
  console.error(`  [DEBUG] Checking for existing user: ${adminUsername}`);

  const usersList = await apiClient.get<User[]>(`/users?search=${adminUsername}`);
  console.error(`  [DEBUG] Users search result: ${JSON.stringify(usersList)}`);

  const existing = usersList.find((u) => u.username === adminUsername);

  if (existing?.id) {
    console.error(`✅ Found existing Admin User: ${existing.id}`);
    return existing.id;
  }

  // Create user via Management API
  console.error('  [DEBUG] Creating new admin user...');
  try {
    const adminUserResponse = await apiClient.post<User>('/users', {
      username: adminUsername,
      primaryEmail: 'admin@originvault.io',
      password: adminPassword,
      name: 'System Admin',
    });

    if (adminUserResponse.id) {
      console.error(`✅ Admin User created: ${adminUserResponse.id}`);
      console.error(`  [DEBUG] Full response: ${JSON.stringify(adminUserResponse)}`);
      return adminUserResponse.id;
    }
  } catch (error) {
    console.error(`⚠️  Admin user creation failed: ${error}`);
  }

  return '';
}

/**
 * Set up admin privileges (add to organization, assign roles, update sign-in mode)
 * Replaces setup_admin_privileges from logto-users-lib.sh
 */
export async function setupAdminPrivileges(
  apiClient: LogtoApiClient,
  adminUserId: string
): Promise<void> {
  if (!adminUserId || adminUserId === 'null') {
    throw new Error('Cannot setup admin privileges: Admin User ID is missing');
  }

  console.error('Setting up admin privileges...');

  // Add user to default organization
  console.error('  → Adding user to organization...');
  try {
    await apiClient.post('/organizations/t-default/users', { userIds: [adminUserId] });
    console.error('  ✅ User added to organization');
  } catch (error: any) {
    if (error.body?.message?.includes('already exists')) {
      console.error('  ✅ User already in organization');
    } else {
      console.error(`  ⚠️  Organization assignment failed: ${error}`);
    }
  }

  // Assign organization admin role
  console.error('  → Assigning organization admin role...');
  try {
    await apiClient.post('/organizations/t-default/users/roles', {
      userIds: [adminUserId],
      organizationRoleIds: ['admin'],
    });
    console.error('  ✅ Organization admin role assigned');
  } catch (error) {
    console.error(`  ⚠️  Organization role assignment failed: ${error}`);
  }

  // Get all user roles and assign them
  console.error('  → Getting user roles...');
  const userRoles = await apiClient.get<Role[]>('/roles?type=User');
  const roleIds = userRoles.map((r) => r.id).filter((id) => id);

  if (roleIds.length > 0) {
    console.error('  → Assigning user roles...');
    try {
      await apiClient.post(`/users/${adminUserId}/roles`, { roleIds });
      console.error('  ✅ User roles assigned');
    } catch (error) {
      console.error(`  ⚠️  User role assignment failed: ${error}`);
    }
  }

  // Update sign-in mode to SignIn (allows login)
  console.error('  → Updating sign-in mode...');
  console.error('  [DEBUG] PATCH /sign-in-exp payload: {"signInMode": "SignIn"}');
  try {
    const signinResponse = await apiClient.patch('/sign-in-exp', { signInMode: 'SignIn' });
    console.error('  ✅ Sign-in mode updated');
    console.error(`  [DEBUG] Response: ${JSON.stringify(signinResponse)}`);
  } catch (error) {
    console.error(`  ⚠️  Sign-in mode update failed: ${error}`);
  }

  console.error('✅ Admin privileges configured');
  console.error('   Admin user will be bootstrapped at the end of initialization.');
}

/**
 * Create required user roles (Portal, Testnet, Mainnet, FeedbackAdmin)
 * Replaces create_user_roles from logto-users-lib.sh
 */
export async function createUserRoles(
  apiClient: LogtoApiClient,
  vault: VaultClient,
  adminUserId?: string
): Promise<{
  defaultRoleId: string;
  testnetRoleId: string;
  mainnetRoleId: string;
  feedbackAdminRoleId: string;
}> {
  console.error('Creating required user roles...');
  const rolesList = await apiClient.get<Role[]>('/roles?type=User');

  // Create Portal/Default Role
  console.error('  → Creating Portal role...');
  let defaultRoleId = await getRoleIdByName(apiClient, 'Portal', rolesList);

  if (!defaultRoleId) {
    try {
      const defaultRoleResponse = await apiClient.post<Role>('/roles', {
        name: 'Portal',
        description: 'Default role for portal users',
        type: 'User',
      });
      defaultRoleId = defaultRoleResponse.id || null;
      if (defaultRoleId) {
        console.error(`  ✅ Portal role created with ID: ${defaultRoleId}`);
      }
    } catch (error) {
      console.error(`  ⚠️  Portal role creation failed: ${error}`);
    }
  } else {
    console.error(`  ✅ Found existing Portal role with ID: ${defaultRoleId}`);
  }

  // Create Testnet Role
  console.error('  → Creating Testnet role...');
  let testnetRoleId = await getRoleIdByName(apiClient, 'Testnet', rolesList);

  if (!testnetRoleId) {
    try {
      const testnetRoleResponse = await apiClient.post<Role>('/roles', {
        name: 'Testnet',
        description: 'Role for testnet users',
        type: 'User',
      });
      testnetRoleId = testnetRoleResponse.id || null;
      if (testnetRoleId) {
        console.error(`  ✅ Testnet role created with ID: ${testnetRoleId}`);
      }
    } catch (error) {
      console.error(`  ⚠️  Testnet role creation failed: ${error}`);
    }
  } else {
    console.error(`  ✅ Found existing Testnet role with ID: ${testnetRoleId}`);
  }

  // Create Mainnet Role
  console.error('  → Creating Mainnet role...');
  let mainnetRoleId = await getRoleIdByName(apiClient, 'Mainnet', rolesList);

  if (!mainnetRoleId) {
    try {
      const mainnetRoleResponse = await apiClient.post<Role>('/roles', {
        name: 'Mainnet',
        description: 'Role for mainnet users',
        type: 'User',
      });
      mainnetRoleId = mainnetRoleResponse.id || null;
      if (mainnetRoleId) {
        console.error(`  ✅ Mainnet role created with ID: ${mainnetRoleId}`);
      }
    } catch (error) {
      console.error(`  ⚠️  Mainnet role creation failed: ${error}`);
    }
  } else {
    console.error(`  ✅ Found existing Mainnet role with ID: ${mainnetRoleId}`);
  }

  // Create FeedbackAdmin Role
  console.error('  → Creating FeedbackAdmin role...');
  let feedbackAdminRoleId = rolesList.find((r) => r.name === 'FeedbackAdmin')?.id || null;

  if (!feedbackAdminRoleId) {
    try {
      const feedbackAdminRoleResponse = await apiClient.post<Role>('/roles', {
        name: 'FeedbackAdmin',
        description: 'Role for feedback system administrators',
        type: 'User',
      });
      feedbackAdminRoleId = feedbackAdminRoleResponse.id || null;
      if (feedbackAdminRoleId) {
        console.error(`  ✅ FeedbackAdmin role created with ID: ${feedbackAdminRoleId}`);
      }
    } catch (error) {
      console.error(`  ⚠️  FeedbackAdmin role creation failed: ${error}`);
    }
  } else {
    console.error(`  ✅ Found existing FeedbackAdmin role with ID: ${feedbackAdminRoleId}`);
  }

  // Store role IDs in Vault
  console.error('  → Storing role IDs in Vault...');
  if (await vault.isHealthy()) {
    if (defaultRoleId) {
      await vault.upsert('ove/config/public', 'LOGTO_DEFAULT_ROLE_ID', defaultRoleId);
      console.error('  ✅ LOGTO_DEFAULT_ROLE_ID stored in Vault');
    }
    if (testnetRoleId) {
      await vault.upsert('ove/config/public', 'LOGTO_TESTNET_ROLE_ID', testnetRoleId);
      console.error('  ✅ LOGTO_TESTNET_ROLE_ID stored in Vault');
    }
    if (mainnetRoleId) {
      await vault.upsert('ove/config/public', 'LOGTO_MAINNET_ROLE_ID', mainnetRoleId);
      console.error('  ✅ LOGTO_MAINNET_ROLE_ID stored in Vault');
    }
  } else {
    console.error('  ⚠️  Vault not reachable; role IDs only in /shared/.env.logto');
  }

  // Assign FeedbackAdmin role to admin user if provided
  if (feedbackAdminRoleId && adminUserId) {
    console.error('  → Assigning FeedbackAdmin role to admin user...');
    try {
      await apiClient.post(`/users/${adminUserId}/roles`, { roleIds: [feedbackAdminRoleId] });
      console.error('  ✅ FeedbackAdmin role assigned to admin user');
    } catch (error) {
      console.error(`  ⚠️  FeedbackAdmin role assignment failed: ${error}`);
    }
  }

  console.error('✅ User roles created and saved');

  return {
    defaultRoleId: defaultRoleId || '',
    testnetRoleId: testnetRoleId || '',
    mainnetRoleId: mainnetRoleId || '',
    feedbackAdminRoleId: feedbackAdminRoleId || '',
  };
}

/**
 * Assign scopes to user roles
 * Replaces assign_scopes_to_user_roles from logto-users-lib.sh
 */
export async function assignScopesToUserRoles(
  apiClient: LogtoApiClient,
  docker: DockerUtils,
  resourceId: string,
  defaultRoleId: string,
  testnetRoleId: string,
  mainnetRoleId: string
): Promise<void> {
  if (!resourceId || resourceId === 'null') {
    console.error('  ⚠️  Resource ID not available, skipping scope assignment to user roles');
    return;
  }

  console.error('Assigning scopes to user roles...');
  console.error(`  [DEBUG] Resource ID: ${resourceId}`);
  console.error(`  [DEBUG] Default Role ID: ${defaultRoleId}`);
  console.error(`  [DEBUG] Testnet Role ID: ${testnetRoleId}`);
  console.error(`  [DEBUG] Mainnet Role ID: ${mainnetRoleId}`);

  // Fetch all scopes from database (more reliable than API pagination)
  console.error('  → Fetching all scopes from database (bypassing API pagination)...');
  
  let allResourceScopes: Scope[] = [];
  try {
    const scopesJson = await docker.psql(
      'logto',
      `SELECT json_agg(json_build_object('id', id, 'name', name))::text FROM scopes WHERE resource_id = '${resourceId}';`
    );
    if (scopesJson.trim()) {
      allResourceScopes = JSON.parse(scopesJson) as Scope[];
    }
  } catch (error) {
    // Fallback to API
    const apiScopes = await apiClient.get<Scope[]>(`/resources/${resourceId}/scopes`);
    allResourceScopes = Array.isArray(apiScopes) ? apiScopes : [];
  }

  const scopeCount = allResourceScopes.length;
  console.error(`  [DEBUG] Retrieved ${scopeCount} scopes from database`);

  // Helper to assign scopes to a role
  const assignScopesToRole = async function(
    roleId: string,
    scopeNames: string[],
    roleName: string
  ): Promise<void> {
    if (!roleId || roleId === 'null') {
      console.error(`  ⚠️  Cannot assign scopes to ${roleName}: Role ID is missing`);
      return;
    }

    console.error(`  → Preparing scopes for ${roleName}...`);
    const scopeIds = scopeNames
      .map((name) => allResourceScopes.find((s) => s.name === name)?.id)
      .filter((id): id is string => !!id && id !== 'null');

    console.error(`  [DEBUG] Found ${scopeIds.length} scopes for ${roleName}`);

    if (scopeIds.length > 0) {
      console.error(`  → Assigning ${scopeIds.length} scopes to ${roleName} (${roleId})...`);
      try {
        await apiClient.post(`/roles/${roleId}/scopes`, { scopeIds });
        console.error(`  ✅ Assigned scopes to ${roleName}`);
      } catch (error) {
        console.error(`  ⚠️  Failed to assign scopes to ${roleName} via API, will verify and fix via DB...`);
        console.error(`  [DEBUG] API Response: ${error}`);
        
        // Fallback: Assign each scope individually via DB
        let fixedCount = 0;
        for (const scopeId of scopeIds) {
          try {
            const exists = await docker.psql(
              'logto',
              `SELECT 1 FROM roles_scopes WHERE role_id = '${roleId}' AND scope_id = '${scopeId}';`
            );
            if (!exists.trim()) {
              const relId = `rel_${Date.now()}_${Math.random().toString(36).substring(7)}`;
              await docker.psql(
                'logto',
                `INSERT INTO roles_scopes (tenant_id, id, role_id, scope_id) VALUES ('default', '${relId}', '${roleId}', '${scopeId}') ON CONFLICT DO NOTHING;`
              );
              fixedCount++;
            }
          } catch (dbError) {
            // Continue with next scope
          }
        }
        
        if (fixedCount > 0) {
          console.error(`  ✅ Fixed ${fixedCount} missing scopes for ${roleName} via DB`);
        }
      }
    } else {
      console.error(`  ⚠️  No valid scopes found for ${roleName}`);
    }
  };

  // Assign Common scopes to Portal (Default) Role
  await assignScopesToRole(defaultRoleId, COMMON_SCOPES_NAMES, 'Portal');

  // Assign Testnet scopes to Testnet Role
  await assignScopesToRole(testnetRoleId, TESTNET_SCOPES_NAMES, 'Testnet');

  // Assign Mainnet scopes to Mainnet Role
  await assignScopesToRole(mainnetRoleId, MAINNET_SCOPES_NAMES, 'Mainnet');
}

