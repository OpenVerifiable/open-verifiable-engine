#!/bin/sh
# Logto Connectors and Sign-In Experience Functions

# Configure email connector for verification codes
configure_email_connector() {
  echo "Configuring email connector for verification codes..." >&2
  echo "  → Checking for existing email connector..." >&2
  CONNECTORS=$(logto_api GET "/connectors")

  # Get fromEmail from environment (required - must be verified in SendGrid)
  if [ -z "$SENDGRID_FROM_EMAIL" ]; then
    echo "  ⚠️  SENDGRID_FROM_EMAIL not set - email connector will not be configured" >&2
    echo "  💡 Set SENDGRID_FROM_EMAIL environment variable with a verified SendGrid sender email" >&2
    FROM_EMAIL=""
  else
    FROM_EMAIL="$SENDGRID_FROM_EMAIL"
  fi
  ENGINE_NAME="${OVE_ENGINE_NAME:-Open Verifiable Engine}"
  FROM_NAME="${SENDGRID_FROM_NAME:-$ENGINE_NAME}"

  # Check if SendGrid connector already exists (by checking connector IDs)
  EXISTING_SENDGRID=$(echo "$CONNECTORS" | jq -r '.[] | select(.connectorId == "sendgrid-email-service") | .id // empty')

  if [ -n "$EXISTING_SENDGRID" ] && [ "$EXISTING_SENDGRID" != "null" ]; then
    echo "  ✅ SendGrid email connector already exists (ID: $EXISTING_SENDGRID)" >&2
    
    # Always update the connector if both API key and email are provided
    if [ -n "$SENDGRID_FROM_EMAIL" ] && [ -n "$SENDGRID_API_KEY" ]; then
      echo "  → Updating SendGrid connector configuration..." >&2
      CURRENT_CONFIG=$(logto_api GET "/connectors/$EXISTING_SENDGRID")
      CURRENT_FROM_EMAIL=$(echo "$CURRENT_CONFIG" | jq -r '.config.fromEmail // empty')
      
      # Update the connector configuration (always update to ensure it's properly configured)
      UPDATE_RESPONSE=$(logto_api PATCH "/connectors/$EXISTING_SENDGRID" "{
        \"config\": {
          \"apiKey\": \"$SENDGRID_API_KEY\",
          \"fromEmail\": \"$FROM_EMAIL\",
          \"fromName\": \"$FROM_NAME\",
          \"templates\": [
            {
              \"usageType\": \"SignIn\",
              \"type\": \"text/plain\",
              \"subject\": \"$ENGINE_NAME - Sign-In Verification Code\",
              \"content\": \"Your sign-in verification code is {{code}}. This code will remain active for 10 minutes.\"
            },
            {
              \"usageType\": \"Register\",
              \"type\": \"text/plain\",
              \"subject\": \"$ENGINE_NAME - Registration Verification Code\",
              \"content\": \"Your sign-up verification code is {{code}}. This code will remain active for 10 minutes.\"
            },
            {
              \"usageType\": \"ForgotPassword\",
              \"type\": \"text/plain\",
              \"subject\": \"$ENGINE_NAME - Password Reset Verification Code\",
              \"content\": \"Your password reset verification code is {{code}}. This code will remain active for 10 minutes.\"
            },
            {
              \"usageType\": \"Generic\",
              \"type\": \"text/plain\",
              \"subject\": \"$ENGINE_NAME - Verification Code\",
              \"content\": \"Your verification code is {{code}}. This code will remain active for 10 minutes.\"
            },
            {
              \"usageType\": \"MfaVerification\",
              \"type\": \"text/plain\",
              \"subject\": \"$ENGINE_NAME - MFA Verification Code\",
              \"content\": \"Your MFA verification code is {{code}}. This code will remain active for 10 minutes.\"
            }
          ]
        }
      }")
      
      if echo "$UPDATE_RESPONSE" | jq -e '.id' > /dev/null 2>&1; then
        UPDATED_FROM_EMAIL=$(echo "$UPDATE_RESPONSE" | jq -r '.config.fromEmail // empty')
        if [ "$UPDATED_FROM_EMAIL" = "$FROM_EMAIL" ]; then
          echo "  ✅ SendGrid connector updated successfully" >&2
          echo "     From Email: $FROM_EMAIL" >&2
          echo "     From Name: $FROM_NAME" >&2
        else
          echo "  ⚠️  Connector update response received but email may not match" >&2
          echo "  [DEBUG] Expected: $FROM_EMAIL, Got: $UPDATED_FROM_EMAIL" >&2
          echo "  [DEBUG] Full response: $UPDATE_RESPONSE" >&2
        fi
      else
        echo "  ⚠️  Failed to update SendGrid connector" >&2
        echo "  Response: $UPDATE_RESPONSE" >&2
        echo "" >&2
        echo "  💡 Please verify:" >&2
        echo "     - SendGrid API key is valid" >&2
        echo "     - From email address ($FROM_EMAIL) is verified in SendGrid" >&2
        echo "     - Visit: https://app.sendgrid.com/settings/sender_auth/senders" >&2
      fi
    else
      echo "  ⚠️  SendGrid connector exists but SENDGRID_API_KEY or SENDGRID_FROM_EMAIL not provided" >&2
      echo "  💡 Provide both to update the connector configuration" >&2
    fi
  elif [ -n "$SENDGRID_API_KEY" ] && [ -n "$FROM_EMAIL" ]; then
    # Create new SendGrid connector
    echo "  → Creating SendGrid email connector..." >&2
    
    EMAIL_CONNECTOR_RESPONSE=$(logto_api POST "/connectors" "{
        \"connectorId\": \"sendgrid-email-service\",
        \"config\": {
          \"apiKey\": \"$SENDGRID_API_KEY\",
          \"fromEmail\": \"$FROM_EMAIL\",
          \"fromName\": \"$FROM_NAME\",
          \"templates\": [
            {
              \"usageType\": \"SignIn\",
              \"type\": \"text/plain\",
              \"subject\": \"$ENGINE_NAME - Sign-In Verification Code\",
              \"content\": \"Your sign-in verification code is {{code}}. This code will remain active for 10 minutes.\"
            },
            {
              \"usageType\": \"Register\",
              \"type\": \"text/plain\",
              \"subject\": \"$ENGINE_NAME - Registration Verification Code\",
              \"content\": \"Your sign-up verification code is {{code}}. This code will remain active for 10 minutes.\"
            },
            {
              \"usageType\": \"ForgotPassword\",
              \"type\": \"text/plain\",
              \"subject\": \"$ENGINE_NAME - Password Reset Verification Code\",
              \"content\": \"Your password reset verification code is {{code}}. This code will remain active for 10 minutes.\"
            },
            {
              \"usageType\": \"Generic\",
              \"type\": \"text/plain\",
              \"subject\": \"$ENGINE_NAME - Verification Code\",
              \"content\": \"Your verification code is {{code}}. This code will remain active for 10 minutes.\"
            },
            {
              \"usageType\": \"MfaVerification\",
              \"type\": \"text/plain\",
              \"subject\": \"$ENGINE_NAME - MFA Verification Code\",
              \"content\": \"Your MFA verification code is {{code}}. This code will remain active for 10 minutes.\"
            }
          ]
        }
    }")
    
    EMAIL_CONNECTOR_ID=$(echo "$EMAIL_CONNECTOR_RESPONSE" | jq -r '.id // empty')
    if [ -n "$EMAIL_CONNECTOR_ID" ] && [ "$EMAIL_CONNECTOR_ID" != "null" ]; then
      echo "  ✅ SendGrid email connector created successfully" >&2
      echo "     From Email: $FROM_EMAIL" >&2
      echo "     From Name: $FROM_NAME" >&2
    else
      echo "  ⚠️  Failed to create SendGrid email connector" >&2
      echo "  Response: $EMAIL_CONNECTOR_RESPONSE" >&2
      echo "" >&2
      echo "  💡 Please verify:" >&2
      echo "     - SendGrid API key is valid" >&2
      echo "     - From email address ($FROM_EMAIL) is verified in SendGrid" >&2
      echo "     - Visit: https://app.sendgrid.com/settings/sender_auth/senders" >&2
      echo "     - You can configure it manually at: http://localhost:3002/console/connectors/passwordless" >&2
    fi
  else
    EMAIL_CONNECTOR_EXISTS=$(echo "$CONNECTORS" | jq -r '[.[] | select(.type == "Email")] | length')
    if [ "$EMAIL_CONNECTOR_EXISTS" -gt 0 ]; then
      echo "  ✅ Email connector already exists (not SendGrid)" >&2
    elif [ -n "$SENDGRID_API_KEY" ] && [ -z "$FROM_EMAIL" ]; then
      echo "  ⚠️  SendGrid API key provided but SENDGRID_FROM_EMAIL not set" >&2
      echo "" >&2
      echo "  📝 To enable verification codes, provide SENDGRID_FROM_EMAIL environment variable" >&2
      echo "     The email must be verified in SendGrid:" >&2
      echo "     https://app.sendgrid.com/settings/sender_auth/senders" >&2
      echo "" >&2
      echo "  💡 Alternative: Use password for now, passkeys will still be mandatory MFA" >&2
    else
      echo "  ⚠️  No SendGrid API key provided (SENDGRID_API_KEY not set)" >&2
      echo "" >&2
      echo "  📝 To enable verification codes, provide SENDGRID_API_KEY during ove init" >&2
      echo "     Or configure an email connector manually:" >&2
      echo "     http://localhost:3002/console/connectors/passwordless" >&2
      echo "" >&2
      echo "  💡 Alternative: Use password for now, passkeys will still be mandatory MFA" >&2
    fi
  fi
}

# Configure sign-in experience: Disable passwords, enable passkeys, require MFA
configure_sign_in_experience() {
  echo "Configuring sign-in experience (passkeys + MFA, verification codes instead of passwords)..." >&2
  echo "  → Getting current sign-in experience settings..." >&2
  CURRENT_SIGNIN_EXP=$(logto_api GET "/sign-in-exp")

  if [ -n "$CURRENT_SIGNIN_EXP" ] && echo "$CURRENT_SIGNIN_EXP" | jq -e '.' > /dev/null 2>&1; then
    echo "  → Updating to use verification codes and passkeys..." >&2
    
    # Build the update payload - use verification codes as primary, passkeys as mandatory MFA
    # Note: Logto requires at least ONE primary authentication factor (password OR verification code)
    # We use verification codes (via email connector) as primary, then passkeys as mandatory MFA
    # Also enable dark mode by default (must include all color fields)
    SIGNIN_EXP_PAYLOAD=$(cat <<EOF
{
  "color": {
    "primaryColor": "#6139F6",
    "darkPrimaryColor": "#8768F8",
    "isDarkModeEnabled": true
  },
  "signIn": {
    "methods": [
      {
        "identifier": "username",
        "password": false,
        "verificationCode": true,
        "isPasswordPrimary": false
      },
      {
        "identifier": "email",
        "password": false,
        "verificationCode": true,
        "isPasswordPrimary": false
      }
    ]
  },
  "signUp": {
    "identifiers": ["email"],
    "password": false,
    "verify": true
  },
  "mfa": {
    "factors": ["WebAuthn", "Totp"],
    "policy": "Mandatory",
    "organizationRequiredMfaPolicy": "NoPrompt"
  }
}
EOF
)
    
    SIGNIN_EXP_UPDATE=$(logto_api PATCH "/sign-in-exp" "$SIGNIN_EXP_PAYLOAD")
    
    if echo "$SIGNIN_EXP_UPDATE" | jq -e '.id' > /dev/null 2>&1; then
      echo "  ✅ Sign-in experience configured:" >&2
      echo "     - Dark mode enabled by default" >&2
      echo "     - Passwords disabled for sign-in and sign-up" >&2
      echo "     - Verification codes enabled (via email connector)" >&2
      echo "     - Passkeys (WebAuthn) enabled as mandatory MFA method" >&2
      echo "     - TOTP enabled as backup MFA method" >&2
      echo "     - MFA policy: Mandatory (required for all users)" >&2
      echo "" >&2
      echo "  📝 Authentication flow:" >&2
      echo "     1. User enters username or email" >&2
      echo "     2. User receives verification code (check /tmp/logto_mock_email_record.txt in container)" >&2
      echo "     3. User enters verification code" >&2
      echo "     4. User MUST use passkey (WebAuthn) - mandatory MFA" >&2
      echo "     5. TOTP available as backup if passkey unavailable" >&2
      echo "" >&2
      echo "  🔐 Result: Passkeys are effectively the primary authentication method" >&2
      echo "  💡 To view verification codes:" >&2
      echo "     docker exec dev-cluster-logto-1 cat /tmp/logto_mock_email_record.txt" >&2
    else
      ERROR_CODE=$(echo "$SIGNIN_EXP_UPDATE" | jq -r '.code // empty')
      if [ "$ERROR_CODE" = "sign_in_experiences.enabled_connector_not_found" ]; then
        echo "  ⚠️  Email connector not found - cannot use verification codes yet" >&2
        echo "" >&2
        echo "  📝 To complete setup:" >&2
        echo "     1. Configure an email connector at: http://localhost:3002/console/connectors/passwordless" >&2
        echo "     2. Then update sign-in experience at: http://localhost:3002/console/experience/sign-in-and-register" >&2
        echo "        - Disable passwords" >&2
        echo "        - Enable verification codes" >&2
        echo "        - Enable WebAuthn and TOTP in MFA" >&2
        echo "        - Set MFA policy to Mandatory" >&2
        echo "" >&2
        echo "  💡 For now, password is enabled (required by Logto)" >&2
        echo "     But passkeys are still mandatory MFA after password entry" >&2
      else
        echo "  ⚠️  Sign-in experience update failed" >&2
        echo "  Response: $SIGNIN_EXP_UPDATE" >&2
        echo "" >&2
        echo "  💡 You can configure this manually in the admin console:" >&2
        echo "     http://localhost:3002/console/experience/sign-in-and-register" >&2
      fi
    fi
  else
    echo "  ⚠️  Could not fetch current sign-in experience settings" >&2
    echo "  💡 You can configure this manually in the admin console:" >&2
    echo "     http://localhost:3002/console/experience/sign-in-and-register" >&2
  fi
}

# Configure custom profile field for name collection during signup
configure_user_profile_fields() {
  echo "Configuring user profile fields for signup..." >&2
  echo "  → Checking for existing 'name' custom profile field..." >&2
  
  # Check if the 'name' field already exists
  EXISTING_FIELDS=$(logto_api GET "/custom-profile-fields")
  EXISTING_NAME_FIELD=""
  
  # Safely check if response is valid JSON and contains the 'name' field
  if [ -n "$EXISTING_FIELDS" ] && echo "$EXISTING_FIELDS" | jq -e '.' > /dev/null 2>&1; then
    EXISTING_NAME_FIELD=$(echo "$EXISTING_FIELDS" | jq -r '.[] | select(.name == "name") | .name // empty' 2>/dev/null || echo "")
  fi
  
  if [ -n "$EXISTING_NAME_FIELD" ] && [ "$EXISTING_NAME_FIELD" = "name" ]; then
    echo "  ✅ Custom profile field 'name' already exists" >&2
    echo "  → Updating to ensure it's required..." >&2
    
    # Update the existing field to ensure it's required
    UPDATE_RESPONSE=$(logto_api PUT "/custom-profile-fields/name" "{
      \"type\": \"Text\",
      \"label\": \"Name\",
      \"required\": true,
      \"config\": {
        \"placeholder\": \"John Doe\",
        \"minLength\": 1,
        \"maxLength\": 100
      }
    }")
    
    if echo "$UPDATE_RESPONSE" | jq -e '.name' > /dev/null 2>&1; then
      UPDATED_REQUIRED=$(echo "$UPDATE_RESPONSE" | jq -r '.required // false')
      if [ "$UPDATED_REQUIRED" = "true" ]; then
        echo "  ✅ Custom profile field 'name' updated successfully (required)" >&2
      else
        echo "  ⚠️  Field updated but required status may not be set correctly" >&2
      fi
    else
      echo "  ⚠️  Failed to update custom profile field 'name'" >&2
      echo "  Response: $UPDATE_RESPONSE" >&2
    fi
  else
    echo "  → Creating custom profile field 'name'..." >&2
    
    # Create the 'name' field as a required text field
    CREATE_RESPONSE=$(logto_api POST "/custom-profile-fields" "{
      \"name\": \"name\",
      \"type\": \"Text\",
      \"label\": \"Name\",
      \"required\": true,
      \"config\": {
        \"placeholder\": \"John Doe\",
        \"minLength\": 1,
        \"maxLength\": 100
      }
    }")
    
    if echo "$CREATE_RESPONSE" | jq -e '.name' > /dev/null 2>&1; then
      CREATED_NAME=$(echo "$CREATE_RESPONSE" | jq -r '.name // empty')
      CREATED_REQUIRED=$(echo "$CREATE_RESPONSE" | jq -r '.required // false')
      if [ "$CREATED_NAME" = "name" ] && [ "$CREATED_REQUIRED" = "true" ]; then
        echo "  ✅ Custom profile field 'name' created successfully (required)" >&2
        echo "     - Field type: Text" >&2
        echo "     - Field label: Name" >&2
        echo "     - Required: Yes" >&2
        echo "     - User data key: name" >&2
        echo "" >&2
        echo "  📝 Users will be prompted to enter their name during signup" >&2
      else
        echo "  ⚠️  Field created but configuration may not be correct" >&2
        echo "  [DEBUG] Name: $CREATED_NAME, Required: $CREATED_REQUIRED" >&2
      fi
    else
      ERROR_CODE=$(echo "$CREATE_RESPONSE" | jq -r '.code // empty')
      if [ "$ERROR_CODE" = "custom_profile_fields.field_already_exists" ]; then
        echo "  ✅ Custom profile field 'name' already exists (created elsewhere)" >&2
      else
        echo "  ⚠️  Failed to create custom profile field 'name'" >&2
        echo "  Response: $CREATE_RESPONSE" >&2
        echo "" >&2
        echo "  💡 You can configure this manually in the admin console:" >&2
        echo "     http://localhost:3002/console/experience/sign-in-and-register" >&2
        echo "     Go to: Sign-in Experience > Collect user profile" >&2
      fi
    fi
  fi
}

# Configure Account Center API for end-user account management
configure_account_center() {
  echo "Configuring Account Center API..." >&2
  echo "  → Getting current Account Center settings..." >&2
  
  CURRENT_ACCOUNT_CENTER=$(logto_api GET "/account-center")
  
  if [ -n "$CURRENT_ACCOUNT_CENTER" ] && echo "$CURRENT_ACCOUNT_CENTER" | jq -e '.' > /dev/null 2>&1; then
    echo "  → Enabling Account Center API..." >&2
    
    # Enable Account API with recommended settings
    # Field values must be: "Off", "ReadOnly", or "Edit"
    ACCOUNT_CENTER_PAYLOAD=$(cat <<EOF
{
  "enabled": true,
  "fields": {
    "username": "Edit",
    "name": "Edit",
    "avatar": "Edit",
    "profile": "Edit",
    "customData": "Edit",
    "email": "Edit",
    "phone": "Edit",
    "social": "Edit",
    "password": "Edit",
    "mfa": "Edit"
  }
}
EOF
)
    
    ACCOUNT_CENTER_UPDATE=$(logto_api PATCH "/account-center" "$ACCOUNT_CENTER_PAYLOAD")
    
    if echo "$ACCOUNT_CENTER_UPDATE" | jq -e '.enabled' > /dev/null 2>&1; then
      ENABLED=$(echo "$ACCOUNT_CENTER_UPDATE" | jq -r '.enabled // false')
      if [ "$ENABLED" = "true" ]; then
        echo "  ✅ Account Center API enabled successfully" >&2
        echo "     - Username: Enabled" >&2
        echo "     - Name: Enabled" >&2
        echo "     - Avatar: Enabled" >&2
        echo "     - Profile: Enabled" >&2
        echo "     - Custom Data: Enabled" >&2
        echo "     - Email: Enabled" >&2
        echo "     - Phone: Enabled" >&2
        echo "     - Social Identities: Enabled" >&2
        echo "     - Password: Enabled" >&2
        echo "     - MFA: Enabled" >&2
        echo "" >&2
        echo "  📝 Users can now manage their account via Account API" >&2
        echo "  📖 API Reference: https://openapi.logto.io/group/endpoint-my-account" >&2
      else
        echo "  ⚠️  Account Center API may not be enabled correctly" >&2
        echo "  [DEBUG] Enabled status: $ENABLED" >&2
      fi
    else
      echo "  ⚠️  Failed to enable Account Center API" >&2
      echo "  Response: $ACCOUNT_CENTER_UPDATE" >&2
      echo "" >&2
      echo "  💡 You can configure this manually in the admin console:" >&2
      echo "     http://localhost:3002/console/account-center" >&2
    fi
  else
    echo "  ⚠️  Could not fetch current Account Center settings" >&2
    echo "  Response: $CURRENT_ACCOUNT_CENTER" >&2
    echo "" >&2
    echo "  💡 You can configure this manually in the admin console:" >&2
    echo "     http://localhost:3002/console/account-center" >&2
  fi
}

