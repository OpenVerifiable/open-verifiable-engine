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







