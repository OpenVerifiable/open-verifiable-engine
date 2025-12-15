import { LogtoApiClient } from './logto-api.js';
import { DockerUtils } from './docker-utils.js';
import type { Application } from './types.js';

/**
 * Create SPA application (for Frontend)
 * Replaces create_spa_application from logto-apps-lib.sh
 */
export async function createSpaApplication(
  apiClient: LogtoApiClient,
  frontendRedirectUris: string[],
  frontendPostLogoutUris: string[]
): Promise<string> {
  console.error('Creating SPA application...');
  console.error(`  [DEBUG] Redirect URIs: ${JSON.stringify(frontendRedirectUris)}`);

  // Check for existing apps with same name first
  const existingApps = (await apiClient.get<Application[]>('/applications')) || [];
  const existingAppIds = existingApps
    .filter((app) => app.name === 'Open Verifiable PUT')
    .map((app) => app.id)
    .filter((id) => id && id !== 'null');

  let spaAppId: string | null = null;

  if (existingAppIds.length > 0) {
    console.error('  ℹ️  Found existing app(s) with same name');
    
    // Keep the first one and update it
    const firstAppId = existingAppIds[0];
    console.error(`    - Keeping and updating App ID: ${firstAppId}`);
    console.error('  → Updating redirect URIs to include ngrok URLs...');
    console.error(`  [DEBUG] Updating app with redirect URIs: ${JSON.stringify(frontendRedirectUris)}`);
    console.error(`  [DEBUG] Updating app with post-logout URIs: ${JSON.stringify(frontendPostLogoutUris)}`);

    try {
      const updateResponse = await apiClient.patch<Application>(`/applications/${firstAppId}`, {
        oidcClientMetadata: {
          redirectUris: frontendRedirectUris,
          postLogoutRedirectUris: frontendPostLogoutUris,
        },
      });

      if (updateResponse.id) {
        const redirectCount = updateResponse.oidcClientMetadata?.redirectUris?.length || 0;
        const postLogoutCount = updateResponse.oidcClientMetadata?.postLogoutRedirectUris?.length || 0;
        
        console.error('  ✅ Updated existing app redirect URIs');
        console.error(`  [DEBUG] Redirect URIs count: ${redirectCount}`);
        console.error(`  [DEBUG] Post-logout URIs count: ${postLogoutCount}`);
        console.error(`  [DEBUG] Updated redirect URIs: ${JSON.stringify(updateResponse.oidcClientMetadata?.redirectUris)}`);
        console.error(`  [DEBUG] Updated post-logout URIs: ${JSON.stringify(updateResponse.oidcClientMetadata?.postLogoutRedirectUris)}`);
        spaAppId = firstAppId;
      } else {
        console.error('  ⚠️  Failed to update existing app');
        console.error(`  [DEBUG] Update response: ${JSON.stringify(updateResponse)}`);
        console.error('  💡 Will attempt to create new app or you may need to update manually');
      }
    } catch (error) {
      console.error(`  ⚠️  Failed to update existing app: ${error}`);
    }

    // Delete duplicate apps
    for (let i = 1; i < existingAppIds.length; i++) {
      const duplicateId = existingAppIds[i];
      console.error(`    - Deleting duplicate App ID: ${duplicateId}`);
      try {
        await apiClient.delete(`/applications/${duplicateId}`);
        console.error('  ✅ Deleted duplicate app');
      } catch (error) {
        console.error(`  ⚠️  Delete failed: ${error}`);
        console.error('  💡 App may have been deleted or doesn\'t exist');
      }
    }
  }

  // Create new app if we don't have one
  if (!spaAppId || spaAppId === 'null') {
    try {
      const spaAppResponse = await apiClient.post<Application>('/applications', {
        name: 'Open Verifiable PUT',
        type: 'SPA',
        oidcClientMetadata: {
          redirectUris: frontendRedirectUris,
          postLogoutRedirectUris: frontendPostLogoutUris,
        },
      });

      spaAppId = spaAppResponse.id || null;
      if (spaAppId && spaAppId !== 'null') {
        console.error(`  ✅ SPA App created with ID: ${spaAppId}`);
        console.error(`  [DEBUG] Full response: ${JSON.stringify(spaAppResponse)}`);
      } else {
        console.error('  ⚠️  Failed to create SPA app');
        console.error(`  [DEBUG] Response: ${JSON.stringify(spaAppResponse)}`);
      }
    } catch (error) {
      console.error(`  ⚠️  Failed to create SPA app: ${error}`);
    }
  }

  return spaAppId || '';
}

/**
 * Create Machine-to-Machine application (for Cheqd Studio)
 * Replaces create_studio_m2m_application from logto-apps-lib.sh
 */
export async function createStudioM2MApplication(
  apiClient: LogtoApiClient,
  docker: DockerUtils
): Promise<{ appId: string; secret: string }> {
  console.error('Creating Cheqd Studio M2M application...');
  
  let studioAppId: string | null = null;
  let studioAppSecret: string = '';

  try {
    const studioAppResponse = await apiClient.post<Application>('/applications', {
      name: 'Cheqd Studio Service',
      type: 'MachineToMachine',
      oidcClientMetadata: {
        redirectUris: [],
        postLogoutRedirectUris: [],
      },
    });

    studioAppId = studioAppResponse.id || null;
    if (studioAppId && studioAppId !== 'null') {
      console.error(`  ✅ Studio M2M App created with ID: ${studioAppId}`);
      console.error(`  [DEBUG] Full response: ${JSON.stringify(studioAppResponse)}`);
    } else {
      console.error('  ⚠️  Failed to create Studio M2M app');
      console.error(`  [DEBUG] Response: ${JSON.stringify(studioAppResponse)}`);
    }
  } catch (error) {
    console.error(`  ⚠️  Failed to create Studio M2M app: ${error}`);
  }

  // Force-set a known secret for Studio because API returns hashed/internal secret
  if (studioAppId) {
    studioAppSecret = `cheqd_studio_secret_${Date.now()}`;
    console.error(`Force-setting secret for Studio App (${studioAppId})...`);
    
    try {
      await docker.psql(
        'logto',
        `UPDATE applications SET secret = '${studioAppSecret.replace(/'/g, "''")}' WHERE id = '${studioAppId}';`
      );
      console.error('  ✅ Secret set in database');
    } catch (error) {
      console.error(`  ⚠️  Failed to set secret: ${error}`);
    }
  }

  return {
    appId: studioAppId || '',
    secret: studioAppSecret,
  };
}

/**
 * Create Machine-to-Machine application (for server-cloud/backend)
 * Replaces create_backend_m2m_application from logto-apps-lib.sh
 */
export async function createBackendM2MApplication(
  apiClient: LogtoApiClient,
  docker: DockerUtils
): Promise<{ appId: string; secret: string }> {
  console.error('Creating server-cloud M2M application...');
  
  let backendAppId: string | null = null;
  let backendAppSecret: string = '';

  try {
    const backendAppResponse = await apiClient.post<Application>('/applications', {
      name: 'Open Verifiable Backend Service',
      type: 'MachineToMachine',
      oidcClientMetadata: {
        redirectUris: [],
        postLogoutRedirectUris: [],
      },
    });

    backendAppId = backendAppResponse.id || null;
    if (backendAppId && backendAppId !== 'null') {
      console.error(`  ✅ Backend M2M App created with ID: ${backendAppId}`);
      console.error(`  [DEBUG] Full response: ${JSON.stringify(backendAppResponse)}`);
    } else {
      console.error('  ⚠️  Failed to create Backend M2M app');
      console.error(`  [DEBUG] Response: ${JSON.stringify(backendAppResponse)}`);
    }
  } catch (error) {
    console.error(`  ⚠️  Failed to create Backend M2M app: ${error}`);
  }

  // Force-set a known secret for Backend because API returns hashed/internal secret
  if (backendAppId) {
    backendAppSecret = `ove_backend_secret_${Date.now()}`;
    console.error(`Force-setting secret for Backend App (${backendAppId})...`);
    
    try {
      await docker.psql(
        'logto',
        `UPDATE applications SET secret = '${backendAppSecret.replace(/'/g, "''")}' WHERE id = '${backendAppId}';`
      );
      console.error('  ✅ Secret set in database');
    } catch (error) {
      console.error(`  ⚠️  Failed to set secret: ${error}`);
    }
  }

  return {
    appId: backendAppId || '',
    secret: backendAppSecret,
  };
}







