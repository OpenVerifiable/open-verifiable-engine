import { LogtoApiClient } from './logto-api.js';
import type { EmailConnectorConfig, SignInExperienceConfig } from './types.js';

interface Connector {
  id: string;
  connectorId: string;
  type: string;
  config?: any;
}

/**
 * Configure email connector for verification codes
 * Replaces configure_email_connector from logto-connectors-lib.sh
 */
export async function configureEmailConnector(apiClient: LogtoApiClient): Promise<void> {
  console.error('Configuring email connector for verification codes...');
  console.error('  → Checking for existing email connector...');

  const connectors = (await apiClient.get<Connector[]>('/connectors')) || [];

  // Get fromEmail from environment (required - must be verified in SendGrid)
  const fromEmail = process.env.SENDGRID_FROM_EMAIL || '';
  const engineName = process.env.OVE_ENGINE_NAME || 'Open Verifiable Engine';
  const fromName = process.env.SENDGRID_FROM_NAME || engineName;

  if (!fromEmail) {
    console.error('  ⚠️  SENDGRID_FROM_EMAIL not set - email connector will not be configured');
    console.error('  💡 Set SENDGRID_FROM_EMAIL environment variable with a verified SendGrid sender email');
  }

  // Check if SendGrid connector already exists
  const existingSendGrid = connectors.find(
    (c) => c.connectorId === 'sendgrid-email-service'
  );

  if (existingSendGrid && existingSendGrid.id) {
    console.error(`  ✅ SendGrid email connector already exists (ID: ${existingSendGrid.id})`);

    // Always update the connector if both API key and email are provided
    if (fromEmail && process.env.SENDGRID_API_KEY) {
      console.error('  → Updating SendGrid connector configuration...');

      const templates = [
        {
          usageType: 'SignIn',
          type: 'text/plain',
          subject: `${engineName} - Sign-In Verification Code`,
          content: 'Your sign-in verification code is {{code}}. This code will remain active for 10 minutes.',
        },
        {
          usageType: 'Register',
          type: 'text/plain',
          subject: `${engineName} - Registration Verification Code`,
          content: 'Your sign-up verification code is {{code}}. This code will remain active for 10 minutes.',
        },
        {
          usageType: 'ForgotPassword',
          type: 'text/plain',
          subject: `${engineName} - Password Reset Verification Code`,
          content: 'Your password reset verification code is {{code}}. This code will remain active for 10 minutes.',
        },
        {
          usageType: 'Generic',
          type: 'text/plain',
          subject: `${engineName} - Verification Code`,
          content: 'Your verification code is {{code}}. This code will remain active for 10 minutes.',
        },
        {
          usageType: 'MfaVerification',
          type: 'text/plain',
          subject: `${engineName} - MFA Verification Code`,
          content: 'Your MFA verification code is {{code}}. This code will remain active for 10 minutes.',
        },
      ];

      try {
        const updateResponse = await apiClient.patch<Connector>(
          `/connectors/${existingSendGrid.id}`,
          {
            config: {
              apiKey: process.env.SENDGRID_API_KEY,
              fromEmail,
              fromName,
              templates,
            },
          }
        );

        if (updateResponse.id) {
          const updatedFromEmail = updateResponse.config?.fromEmail || '';
          if (updatedFromEmail === fromEmail) {
            console.error('  ✅ SendGrid connector updated successfully');
            console.error(`     From Email: ${fromEmail}`);
            console.error(`     From Name: ${fromName}`);
          } else {
            console.error('  ⚠️  Connector update response received but email may not match');
            console.error(`  [DEBUG] Expected: ${fromEmail}, Got: ${updatedFromEmail}`);
          }
        }
      } catch (error) {
        console.error('  ⚠️  Failed to update SendGrid connector');
        console.error(`  Response: ${error}`);
        console.error('');
        console.error('  💡 Please verify:');
        console.error('     - SendGrid API key is valid');
        console.error(`     - From email address (${fromEmail}) is verified in SendGrid`);
        console.error('     - Visit: https://app.sendgrid.com/settings/sender_auth/senders');
      }
    } else {
      console.error('  ⚠️  SendGrid connector exists but SENDGRID_API_KEY or SENDGRID_FROM_EMAIL not provided');
      console.error('  💡 Provide both to update the connector configuration');
    }
  } else if (process.env.SENDGRID_API_KEY && fromEmail) {
    // Create new SendGrid connector
    console.error('  → Creating SendGrid email connector...');

    const templates = [
      {
        usageType: 'SignIn',
        type: 'text/plain',
        subject: `${engineName} - Sign-In Verification Code`,
        content: 'Your sign-in verification code is {{code}}. This code will remain active for 10 minutes.',
      },
      {
        usageType: 'Register',
        type: 'text/plain',
        subject: `${engineName} - Registration Verification Code`,
        content: 'Your sign-up verification code is {{code}}. This code will remain active for 10 minutes.',
      },
      {
        usageType: 'ForgotPassword',
        type: 'text/plain',
        subject: `${engineName} - Password Reset Verification Code`,
        content: 'Your password reset verification code is {{code}}. This code will remain active for 10 minutes.',
      },
      {
        usageType: 'Generic',
        type: 'text/plain',
        subject: `${engineName} - Verification Code`,
        content: 'Your verification code is {{code}}. This code will remain active for 10 minutes.',
      },
      {
        usageType: 'MfaVerification',
        type: 'text/plain',
        subject: `${engineName} - MFA Verification Code`,
        content: 'Your MFA verification code is {{code}}. This code will remain active for 10 minutes.',
      },
    ];

    try {
      const emailConnectorResponse = await apiClient.post<Connector>('/connectors', {
        connectorId: 'sendgrid-email-service',
        config: {
          apiKey: process.env.SENDGRID_API_KEY,
          fromEmail,
          fromName,
          templates,
        },
      });

      if (emailConnectorResponse.id) {
        console.error('  ✅ SendGrid email connector created successfully');
        console.error(`     From Email: ${fromEmail}`);
        console.error(`     From Name: ${fromName}`);
      } else {
        console.error('  ⚠️  Failed to create SendGrid email connector');
        console.error(`  Response: ${JSON.stringify(emailConnectorResponse)}`);
      }
    } catch (error) {
      console.error('  ⚠️  Failed to create SendGrid email connector');
      console.error(`  Response: ${error}`);
      console.error('');
      console.error('  💡 Please verify:');
      console.error('     - SendGrid API key is valid');
      console.error(`     - From email address (${fromEmail}) is verified in SendGrid`);
      console.error('     - Visit: https://app.sendgrid.com/settings/sender_auth/senders');
    }
  } else {
    const emailConnectorExists = connectors.filter((c) => c.type === 'Email').length > 0;
    if (emailConnectorExists) {
      console.error('  ✅ Email connector already exists (not SendGrid)');
    } else if (process.env.SENDGRID_API_KEY && !fromEmail) {
      console.error('  ⚠️  SendGrid API key provided but SENDGRID_FROM_EMAIL not set');
      console.error('');
      console.error('  📝 To enable verification codes, provide SENDGRID_FROM_EMAIL environment variable');
      console.error('     The email must be verified in SendGrid:');
      console.error('     https://app.sendgrid.com/settings/sender_auth/senders');
    } else {
      console.error('  ⚠️  No SendGrid API key provided (SENDGRID_API_KEY not set)');
      console.error('');
      console.error('  📝 To enable verification codes, provide SENDGRID_API_KEY during ove init');
    }
  }
}

/**
 * Configure Bluesky (AT Protocol) connector if configuration is provided.
 * Expects BLUESKY_CLIENT_METADATA_URI, BLUESKY_CLIENT_ID, BLUESKY_JWKS_URI env or Vault.
 * Requires private_key_jwt for confidential client security.
 * Automatically uses SYSTEM_ADMIN_API_KEY from Vault if BLUESKY_ASSERTION_API_KEY is not set.
 * 
 * If connector already exists, preserves existing config and only updates assertion endpoint/key.
 */
export async function configureBlueskyConnector(
  apiClient: LogtoApiClient,
  vault?: { get: (path: string, key?: string) => Promise<string | null> }
): Promise<void> {
  console.error('Configuring Bluesky AT Protocol connector...');

  // Query existing connector first
  const connectors = (await apiClient.get<Connector[]>('/connectors')) || [];
  const existing = connectors.find((c) => c.connectorId === 'bluesky-web');

  // If connector exists, use its existing config as base
  let config: Record<string, unknown>;
  if (existing?.config) {
    // Reconfiguration: preserve existing config
    config = { ...existing.config };
    console.error('  → Found existing Bluesky connector, preserving configuration...');
  } else {
    // Initial configuration: read from environment variables
  const clientMetadataUri = process.env.BLUESKY_CLIENT_METADATA_URI;
  const clientId = process.env.BLUESKY_CLIENT_ID;
  const jwksUri = process.env.BLUESKY_JWKS_URI;
  const scope = process.env.BLUESKY_SCOPE || 'atproto transition:generic';

  if (!clientMetadataUri || !clientId || !jwksUri) {
    console.error('  ⚠️  Bluesky credentials not provided, skipping');
    console.error('  💡 Required: BLUESKY_CLIENT_METADATA_URI, BLUESKY_CLIENT_ID, BLUESKY_JWKS_URI');
    return;
  }

    config = { 
    clientMetadataUri, 
    clientId, 
    jwksUri, 
    scope,
    tokenEndpointAuthMethod: 'private_key_jwt' as const,
  };
  }

  // Ensure tokenEndpointAuthMethod is set
  if (!config.tokenEndpointAuthMethod) {
    config.tokenEndpointAuthMethod = 'private_key_jwt';
  }

  // Get assertion API key - fall back to system admin API key from Vault
  let assertionApiKey: string | undefined = process.env.BLUESKY_ASSERTION_API_KEY;
  
  if (!assertionApiKey && vault) {
    console.error('  → BLUESKY_ASSERTION_API_KEY not set, fetching SYSTEM_ADMIN_API_KEY from Vault...');
    const vaultApiKey = await vault.get('ove/config', 'SYSTEM_ADMIN_API_KEY');
    assertionApiKey = vaultApiKey || undefined;
    
    if (assertionApiKey) {
      console.error('  ✅ Using SYSTEM_ADMIN_API_KEY for Bluesky assertion endpoint');
    } else {
      console.error('  ⚠️  No API key available for Bluesky assertion endpoint');
      console.error('  ⚠️  Connector will be created/updated but PAR may fail');
      // Continue without API key - connector can still be created, just without assertion endpoint
    }
  }

  // Construct assertion endpoint from existing config or environment
  let assertionEndpoint = process.env.BLUESKY_ASSERTION_ENDPOINT;
  if (!assertionEndpoint) {
    // Try to get from existing config
    assertionEndpoint = config.assertionEndpoint as string | undefined;
    
    // If still not set, construct from OVE_PUBLIC_ENDPOINT or clientMetadataUri
    if (!assertionEndpoint) {
      const publicEndpoint = process.env.OVE_PUBLIC_ENDPOINT;
      if (publicEndpoint) {
        assertionEndpoint = `${publicEndpoint}/api/v1/bluesky/client-assertion`;
      } else if (config.clientMetadataUri) {
        // Extract base URL from clientMetadataUri
        try {
          const url = new URL(config.clientMetadataUri as string);
          assertionEndpoint = `${url.origin}/api/v1/bluesky/client-assertion`;
        } catch {
          // Invalid URL, skip
        }
      }
    }
  }
  
  // Add/update server endpoints for client assertion (if available)
  if (assertionEndpoint && assertionApiKey) {
    config.assertionEndpoint = assertionEndpoint;
    config.assertionApiKey = assertionApiKey;
    console.error(`  ✅ Assertion endpoint configured: ${assertionEndpoint}`);
  } else {
    console.error('  ⚠️  Cannot configure assertion endpoint (missing endpoint or API key)');
    // Continue without assertion endpoint - connector can still be created/updated
    // but PAR will fail unless privateKeyJwk is provided in config
  }
  
  // Update state endpoint if provided
  const stateEndpoint = process.env.BLUESKY_STATE_ENDPOINT;
  if (stateEndpoint && assertionApiKey) {
    config.stateEndpoint = stateEndpoint;
    config.stateApiKey = assertionApiKey;
  }

  if (existing?.id) {
    console.error(`  ✅ Bluesky connector exists (ID: ${existing.id}), updating...`);
    await apiClient.patch(`/connectors/${existing.id}`, { config });
    console.error('  ✅ Bluesky connector updated with assertion API key');
  } else {
    console.error('  → Creating Bluesky connector...');
    await apiClient.post('/connectors', {
      connectorId: 'bluesky-web',
      config,
    });
    console.error('  ✅ Bluesky connector created with private_key_jwt');
  }
}

/**
 * Test Bluesky connector by running unit and integration tests
 * Non-blocking: logs warnings but doesn't fail provisioning
 */
export async function testBlueskyConnector(
  connectorPath: string,
  vault: { get: (path: string, key?: string) => Promise<string | null> }
): Promise<void> {
  const shouldTest = process.env.TEST_CONNECTORS !== 'false';
  if (!shouldTest) {
    console.error('  ⏭️  Connector testing disabled (TEST_CONNECTORS=false)');
    return;
  }

  const { existsSync } = await import('fs');
  if (!existsSync(connectorPath)) {
    console.error('  ⚠️  Bluesky connector package not found, skipping tests');
    console.error(`  💡 Expected at: ${connectorPath}`);
    return;
  }

  try {
    const { execa } = await import('execa');
    
    // Run unit tests (no real account needed)
    console.error('  → Running unit tests...');
    try {
      const unitTestResult = await execa('npm', ['run', 'test:unit'], {
        cwd: connectorPath,
        timeout: 60000, // 60 second timeout
        reject: false,
      });
      
      if (unitTestResult.exitCode === 0) {
        console.error('  ✅ Unit tests passed');
      } else {
        console.error('  ⚠️  Unit tests failed (non-blocking)');
        console.error(`  💡 Test output: ${unitTestResult.stdout.substring(0, 200)}...`);
      }
    } catch (error) {
      console.error('  ⚠️  Unit tests failed to run (non-blocking)');
      console.error(`  💡 Error: ${error instanceof Error ? error.message : String(error)}`);
    }

    // Run integration tests if test account configured
    const testHandle = process.env.TEST_BLUESKY_HANDLE;
    if (testHandle) {
      console.error('  → Running integration tests with real account...');
      try {
        const integrationTestResult = await execa('npm', ['run', 'test:integration'], {
          cwd: connectorPath,
          timeout: 120000, // 120 second timeout for real network requests
          reject: false,
        });
        
        if (integrationTestResult.exitCode === 0) {
          console.error('  ✅ Integration tests passed');
        } else {
          console.error('  ⚠️  Integration tests failed (non-blocking)');
          console.error(`  💡 Test output: ${integrationTestResult.stdout.substring(0, 200)}...`);
        }
      } catch (error) {
        console.error('  ⚠️  Integration tests failed to run (non-blocking)');
        console.error(`  💡 Error: ${error instanceof Error ? error.message : String(error)}`);
      }
    } else {
      console.error('  ℹ️  Integration tests skipped (TEST_BLUESKY_HANDLE not set)');
    }
  } catch (error) {
    console.error('  ⚠️  Failed to run connector tests (non-blocking)');
    console.error(`  💡 Error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Verify Bluesky endpoints are accessible and properly configured
 * Checks client metadata, JWKS, protected endpoints, and Vault keys
 */
export async function verifyBlueskyEndpoints(
  publicEndpoint: string,
  vault: { get: (path: string, key?: string) => Promise<string | null> }
): Promise<boolean> {
  const shouldVerify = process.env.VERIFY_BLUESKY_ENDPOINTS !== 'false';
  if (!shouldVerify) {
    console.error('  ⏭️  Endpoint verification disabled (VERIFY_BLUESKY_ENDPOINTS=false)');
    return true;
  }

  console.error('  → Verifying Bluesky endpoints...');
  let allPassed = true;

  // Check client metadata endpoint
  try {
    const metadataUrl = `${publicEndpoint}/.well-known/oauth-client-metadata.json`;
    const metadataResponse = await fetch(metadataUrl);
    if (!metadataResponse.ok) {
      console.error(`  ❌ Client metadata endpoint not accessible: ${metadataUrl}`);
      allPassed = false;
    } else {
      const metadata = (await metadataResponse.json()) as Record<string, unknown>;
      if (!metadata.client_id || !metadata.jwks_uri) {
        console.error('  ❌ Client metadata missing required fields');
        allPassed = false;
      } else {
        console.error('  ✅ Client metadata endpoint accessible');
      }
    }
  } catch (error) {
    console.error(`  ❌ Cannot reach client metadata endpoint: ${error instanceof Error ? error.message : String(error)}`);
    allPassed = false;
  }

  // Check JWKS endpoint
  try {
    const jwksUrl = `${publicEndpoint}/.well-known/jwks.json`;
    const jwksResponse = await fetch(jwksUrl);
    if (!jwksResponse.ok) {
      console.error(`  ❌ JWKS endpoint not accessible: ${jwksUrl}`);
      allPassed = false;
    } else {
      const jwks = (await jwksResponse.json()) as { keys?: unknown[] };
      if (!jwks.keys || !Array.isArray(jwks.keys) || jwks.keys.length === 0) {
        console.error('  ❌ JWKS missing keys array');
        allPassed = false;
      } else {
        console.error('  ✅ JWKS endpoint accessible');
      }
    }
  } catch (error) {
    console.error(`  ❌ Cannot reach JWKS endpoint: ${error instanceof Error ? error.message : String(error)}`);
    allPassed = false;
  }

  // Check protected endpoints (should return 401 without API key)
  try {
    const assertionUrl = `${publicEndpoint}/api/v1/bluesky/client-assertion`;
    const assertionResponse = await fetch(assertionUrl, { method: 'POST' });
    if (assertionResponse.status !== 401 && assertionResponse.status !== 403) {
      console.error(`  ⚠️  Client assertion endpoint may not be protected (status: ${assertionResponse.status})`);
    } else {
      console.error('  ✅ Client assertion endpoint is protected');
    }
  } catch (error) {
    console.error(`  ⚠️  Cannot verify client assertion endpoint: ${error instanceof Error ? error.message : String(error)}`);
  }

  try {
    const stateUrl = `${publicEndpoint}/api/v1/bluesky/state`;
    const stateResponse = await fetch(stateUrl, { method: 'POST' });
    if (stateResponse.status !== 401 && stateResponse.status !== 403) {
      console.error(`  ⚠️  State endpoint may not be protected (status: ${stateResponse.status})`);
    } else {
      console.error('  ✅ State endpoint is protected');
    }
  } catch (error) {
    console.error(`  ⚠️  Cannot verify state endpoint: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Check client keys in Vault
  try {
    const publicKey = await vault.get('ove/config/bluesky/client', 'public_key');
    const privateKey = await vault.get('ove/config/bluesky/client', 'private_key');
    const kid = await vault.get('ove/config/bluesky/client', 'kid');

    if (!publicKey || !privateKey || !kid) {
      console.error('  ⚠️  Client keys not found in Vault (will be auto-generated on first use)');
      console.error('  💡 Keys will be created when server starts');
    } else {
      console.error('  ✅ Client keys found in Vault');
    }
  } catch (error) {
    console.error(`  ⚠️  Cannot check Vault keys: ${error instanceof Error ? error.message : String(error)}`);
  }

  return allPassed;
}

/**
 * Configure sign-in experience: Disable passwords, enable passkeys, require MFA
 * Replaces configure_sign_in_experience from logto-connectors-lib.sh
 */
export async function configureSignInExperience(apiClient: LogtoApiClient): Promise<void> {
  console.error('Configuring sign-in experience (passkeys + MFA, verification codes instead of passwords)...');
  console.error('  → Getting current sign-in experience settings...');

  try {
    const currentSigninExp = await apiClient.get<any>('/sign-in-exp');

    if (currentSigninExp) {
      console.error('  → Updating to use verification codes and passkeys...');

      const engineName = process.env.OVE_ENGINE_NAME || 'Open Verifiable Engine';

      const signinExpPayload: SignInExperienceConfig = {
        color: {
          primaryColor: '#6139F6',
          darkPrimaryColor: '#8768F8',
          isDarkModeEnabled: true,
        },
        signIn: {
          methods: [
            {
              identifier: 'username',
              password: false,
              verificationCode: true,
              isPasswordPrimary: false,
            },
            {
              identifier: 'email',
              password: false,
              verificationCode: true,
              isPasswordPrimary: false,
            },
          ],
        },
        signUp: {
          identifiers: ['email'],
          password: false,
          verify: true,
        },
        mfa: {
          factors: ['WebAuthn', 'Totp'],
          policy: 'Mandatory',
          organizationRequiredMfaPolicy: 'NoPrompt',
        },
      };

      try {
        const signinExpUpdate = await apiClient.patch<any>('/sign-in-exp', signinExpPayload);

        if (signinExpUpdate.id) {
          console.error('  ✅ Sign-in experience configured:');
          console.error('     - Dark mode enabled by default');
          console.error('     - Passwords disabled for sign-in and sign-up');
          console.error('     - Verification codes enabled (via email connector)');
          console.error('     - Passkeys (WebAuthn) enabled as mandatory MFA method');
          console.error('     - TOTP enabled as backup MFA method');
          console.error('     - MFA policy: Mandatory (required for all users)');
        }
      } catch (error: any) {
        if (error.body?.code === 'sign_in_experiences.enabled_connector_not_found') {
          console.error('  ⚠️  Email connector not found - cannot use verification codes yet');
          console.error('');
          console.error('  📝 To complete setup:');
          console.error('     1. Configure an email connector');
          console.error('     2. Then update sign-in experience');
        } else {
          console.error('  ⚠️  Sign-in experience update failed');
          console.error(`  Response: ${JSON.stringify(error)}`);
        }
      }
    }
  } catch (error) {
    console.error('  ⚠️  Could not fetch current sign-in experience settings');
    console.error(`  Error: ${error}`);
  }
}

/**
 * Configure custom profile field for name collection during signup
 * Replaces configure_user_profile_fields from logto-connectors-lib.sh
 */
export async function configureUserProfileFields(apiClient: LogtoApiClient): Promise<void> {
  console.error('Configuring user profile fields for signup...');
  console.error("  → Checking for existing 'name' custom profile field...");

  try {
    const existingFields = await apiClient.get<any[]>('/custom-profile-fields');
    const existingNameField = existingFields?.find((f) => f.name === 'name');

    if (existingNameField) {
      console.error("  ✅ Custom profile field 'name' already exists");
      console.error("  → Updating to ensure it's required...");

      try {
        const updateResponse = await apiClient.put('/custom-profile-fields/name', {
          type: 'Text',
          label: 'Name',
          required: true,
          config: {
            placeholder: 'John Doe',
            minLength: 1,
            maxLength: 100,
          },
        });

        if (updateResponse.name) {
          console.error("  ✅ Custom profile field 'name' updated successfully (required)");
        }
      } catch (error) {
        console.error("  ⚠️  Failed to update custom profile field 'name'");
        console.error(`  Response: ${error}`);
      }
    } else {
      console.error("  → Creating custom profile field 'name'...");

      try {
        const createResponse = await apiClient.post('/custom-profile-fields', {
          name: 'name',
          type: 'Text',
          label: 'Name',
          required: true,
          config: {
            placeholder: 'John Doe',
            minLength: 1,
            maxLength: 100,
          },
        });

        if (createResponse.name === 'name' && createResponse.required === true) {
          console.error("  ✅ Custom profile field 'name' created successfully (required)");
        }
      } catch (error: any) {
        if (error.body?.code === 'custom_profile_fields.field_already_exists') {
          console.error("  ✅ Custom profile field 'name' already exists (created elsewhere)");
        } else {
          console.error("  ⚠️  Failed to create custom profile field 'name'");
          console.error(`  Response: ${error}`);
        }
      }
    }
  } catch (error) {
    console.error("  ⚠️  Could not fetch custom profile fields");
    console.error(`  Error: ${error}`);
  }
}

/**
 * Configure Account Center API for end-user account management
 * Replaces configure_account_center from logto-connectors-lib.sh
 */
export async function configureAccountCenter(apiClient: LogtoApiClient): Promise<void> {
  console.error('Configuring Account Center API...');
  console.error('  → Getting current Account Center settings...');

  try {
    const currentAccountCenter = await apiClient.get<any>('/account-center');

    if (currentAccountCenter) {
      console.error('  → Enabling Account Center API...');

      const accountCenterPayload = {
        enabled: true,
        fields: {
          username: 'Edit',
          name: 'Edit',
          avatar: 'Edit',
          profile: 'Edit',
          customData: 'Edit',
          email: 'Edit',
          phone: 'Edit',
          social: 'Edit',
          password: 'Edit',
          mfa: 'Edit',
        },
      };

      try {
        const accountCenterUpdate = await apiClient.patch<any>('/account-center', accountCenterPayload);

        if (accountCenterUpdate.enabled === true) {
          console.error('  ✅ Account Center API enabled successfully');
          console.error('     - All fields enabled for editing');
        }
      } catch (error) {
        console.error('  ⚠️  Failed to enable Account Center API');
        console.error(`  Response: ${error}`);
      }
    }
  } catch (error) {
    console.error('  ⚠️  Could not fetch current Account Center settings');
    console.error(`  Error: ${error}`);
  }
}







