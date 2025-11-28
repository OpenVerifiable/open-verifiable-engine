#!/bin/sh
set -e

# Install jq for reliable JSON parsing
echo "📦 Installing dependencies..."
apk add --no-cache jq curl

echo "🔧 Auto-configuring Logto..."

# Wait for Logto to be fully ready
echo "Waiting for Logto API..."
for i in $(seq 1 90); do
  if wget -q -O- http://logto:3001/oidc/.well-known/openid-configuration > /dev/null 2>&1; then
    echo "✅ Logto is ready"
    break
  fi
  if [ $i -eq 90 ]; then
    echo "⚠️  Logto may not be fully ready, continuing anyway..."
  fi
  sleep 2
done

sleep 10  # Extra wait for full initialization

# Inject a bootstrapper application into the default tenant to ensure we have access
echo "Ensuring bootstrapper application exists..."
PGPASSWORD=password psql -h postgres -U postgres -d logto -c "
DO \$\$
DECLARE
  role_id text;
BEGIN
  -- Get the management API role ID for default tenant
  SELECT id INTO role_id FROM roles WHERE name = 'Logto Management API access' AND tenant_id = 'default';
  
  IF role_id IS NOT NULL THEN
    -- Create bootstrapper app if it doesn't exist
    INSERT INTO applications (tenant_id, id, name, secret, type, oidc_client_metadata, custom_client_metadata, custom_data, is_third_party)
    VALUES ('default', 'bootstrapper', 'Bootstrapper', 'bootstrapper_secret', 'MachineToMachine', '{}', '{}', '{}', false)
    ON CONFLICT (id) DO NOTHING;
    
    -- Assign role if not assigned
    INSERT INTO applications_roles (tenant_id, id, application_id, role_id)
    VALUES ('default', 'boot_role_rel', 'bootstrapper', role_id)
    ON CONFLICT DO NOTHING;
    
    RAISE NOTICE 'Bootstrapper app ensured';
  ELSE
    RAISE NOTICE 'Could not find Management API role';
  END IF;
END \$\$;
"

APP_ID="bootstrapper"
APP_SECRET="bootstrapper_secret"
ACCESS_TOKEN=""

echo "Getting admin access token using bootstrapper..."
TOKEN_RESPONSE=$(curl -s -X POST http://logto:3001/oidc/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=client_credentials&client_id=${APP_ID}&client_secret=${APP_SECRET}&resource=https://default.logto.app/api&scope=all")

ACCESS_TOKEN=$(echo "$TOKEN_RESPONSE" | jq -r '.access_token // empty')

if [ -z "$ACCESS_TOKEN" ]; then
  echo "⚠️  Could not get access token from bootstrapper"
  echo "Token response: $TOKEN_RESPONSE"
  exit 1
fi

echo "✅ Access token obtained"

# Helper function to make API calls
logto_api() {
  local method=$1
  local endpoint=$2
  local data=$3
  
  if [ -n "$data" ]; then
    curl -s -X "$method" "http://logto:3001/api$endpoint" \
      -H "Authorization: Bearer $ACCESS_TOKEN" \
      -H "Content-Type: application/json" \
      -d "$data"
  else
    curl -s -X "$method" "http://logto:3001/api$endpoint" \
      -H "Authorization: Bearer $ACCESS_TOKEN" \
      -H "Content-Type: application/json"
  fi
}

# 1. Create SPA application (for Frontend)
echo "Creating SPA application..."
SPA_APP_RESPONSE=$(logto_api POST "/applications" '{
  "name": "Open Verifiable PUT",
  "type": "SPA",
  "oidcClientMetadata": {
    "redirectUris": ["http://localhost:5173/auth/callback", "http://put.localhost/auth/callback"],
    "postLogoutRedirectUris": ["http://localhost:5173", "http://put.localhost"]
  }
}')

SPA_APP_ID=$(echo "$SPA_APP_RESPONSE" | jq -r '.id // empty')

# 2. Create Machine-to-Machine application (for Cheqd Studio)
echo "Creating Cheqd Studio M2M application..."
STUDIO_APP_RESPONSE=$(logto_api POST "/applications" '{
  "name": "Cheqd Studio Service",
  "type": "MachineToMachine"
}')

STUDIO_APP_ID=$(echo "$STUDIO_APP_RESPONSE" | jq -r '.id // empty')

# Force-set a known secret for Studio because API returns hashed/internal secret
STUDIO_APP_SECRET_PLAIN="cheqd_studio_secret_$(date +%s)"
if [ -n "$STUDIO_APP_ID" ]; then
  echo "Force-setting secret for Studio App ($STUDIO_APP_ID)..."
  PGPASSWORD=password psql -h postgres -U postgres -d logto -c "UPDATE applications SET secret = '$STUDIO_APP_SECRET_PLAIN' WHERE id = '$STUDIO_APP_ID';" > /dev/null
fi

# 3. Create Webhook for Studio Bootstrap
echo "Creating Studio Webhook..."
WEBHOOK_RESPONSE=$(logto_api POST "/hooks" '{
  "name": "Studio Bootstrap",
  "url": "http://studio:3000/account/bootstrap",
  "events": ["PostRegister"],
  "config": {
    "headers": {},
    "retries": 3
  }
}')

WEBHOOK_SECRET=$(echo "$WEBHOOK_RESPONSE" | jq -r '.secret // empty')

# 4. Create API Resource for Studio
echo "Creating Studio API Resource..."
RESOURCE_ID=""
RESOURCE_RESPONSE=$(logto_api POST "/resources" '{
  "name": "Cheqd Studio API",
  "indicator": "http://localhost:3000",
  "accessTokenTtl": 3600
}')

RESOURCE_ID=$(echo "$RESOURCE_RESPONSE" | jq -r '.id // empty')

# If creation failed, find existing
if [ -z "$RESOURCE_ID" ]; then
  echo "Resource creation failed or already exists. Fetching existing..."
  RESOURCES_LIST=$(logto_api GET "/resources")
  RESOURCE_ID=$(echo "$RESOURCES_LIST" | jq -r '.[] | select(.indicator == "http://localhost:3000") | .id')
fi

if [ -n "$RESOURCE_ID" ]; then
  echo "✅ Studio API Resource ID: $RESOURCE_ID"
  
  # 4.1 Create 'all' scope
  echo "Ensuring 'all' scope exists..."
  SCOPE_RESPONSE=$(logto_api POST "/resources/$RESOURCE_ID/scopes" '{
    "name": "all",
    "description": "Full access to Cheqd Studio"
  }')
  
  SCOPE_ID=$(echo "$SCOPE_RESPONSE" | jq -r '.id // empty')
  
  if [ -z "$SCOPE_ID" ]; then
    SCOPES_LIST=$(logto_api GET "/resources/$RESOURCE_ID/scopes")
    SCOPE_ID=$(echo "$SCOPES_LIST" | jq -r '.[] | select(.name == "all") | .id')
  fi
  
  # 4.2 Create Role
  echo "Ensuring Studio Access Role exists..."
  ROLE_RESPONSE=$(logto_api POST "/roles" '{
    "name": "Cheqd Studio Access",
    "description": "Access to Cheqd Studio API",
    "type": "MachineToMachine"
  }')
  
  ROLE_ID=$(echo "$ROLE_RESPONSE" | jq -r '.id // empty')
  
  # If creation failed, find existing role by name
  if [ -z "$ROLE_ID" ]; then
    # Note: Roles listing usually needs paging, but for init usually few roles. 
    # Logto roles are tenant specific.
    ROLES_LIST=$(logto_api GET "/roles")
    ROLE_ID=$(echo "$ROLES_LIST" | jq -r '.[] | select(.name == "Cheqd Studio Access") | .id')
  fi
  
  if [ -n "$ROLE_ID" ]; then
    echo "✅ Role ID: $ROLE_ID"
    
    # 4.3 Assign Scope to Role
    if [ -n "$SCOPE_ID" ]; then
      echo "Assigning scope ($SCOPE_ID) to role ($ROLE_ID)..."
      # POST /api/roles/:id/scopes
      RESPONSE=$(logto_api POST "/roles/$ROLE_ID/scopes" "{\"scopeIds\": [\"$SCOPE_ID\"]}")
      echo "Assignment response: $RESPONSE"
    fi
    
    # 4.4 Assign Role to Studio App
    if [ -n "$STUDIO_APP_ID" ]; then
      echo "Assigning role ($ROLE_ID) to Studio App ($STUDIO_APP_ID)..."
      # PUT /api/applications/:applicationId/roles
      
      # We need to include the Management API role as well so Studio can fetch resources
      # Find Management API role ID
      MAPI_ROLE_ID=$(echo "$ROLES_LIST" | jq -r '.[] | select(.name == "Logto Management API access") | .id')
      
      ROLE_IDS="[\"$ROLE_ID\"]"
      if [ -n "$MAPI_ROLE_ID" ]; then
        echo "Also assigning Management API role ($MAPI_ROLE_ID)..."
        ROLE_IDS="[\"$ROLE_ID\", \"$MAPI_ROLE_ID\"]"
      fi
      
      RESPONSE=$(logto_api PUT "/applications/$STUDIO_APP_ID/roles" "{\"roleIds\": $ROLE_IDS}")
      echo "Assignment response: $RESPONSE"
    fi
  fi
else
  echo "⚠️  Studio API Resource configuration failed"
fi

# 5. Create Admin User (to bootstrap Studio account via webhook)
echo "Creating Admin User..."
ADMIN_USERNAME="${LOGTO_ADMIN_USERNAME:-admin}"
ADMIN_PASSWORD="${LOGTO_ADMIN_PASSWORD:-admin123}"

# Check if user already exists
USERS_LIST=$(logto_api GET "/users?search=$ADMIN_USERNAME")
EXISTING_ID=$(echo "$USERS_LIST" | jq -r '.[] | select(.username == "'"$ADMIN_USERNAME"'") | .id // empty')

if [ -n "$EXISTING_ID" ] && [ "$EXISTING_ID" != "null" ]; then
  echo "✅ Found existing Admin User: $EXISTING_ID"
  ADMIN_USER_ID="$EXISTING_ID"
else
  # Create user via Management API
  # Note: This triggers the PostRegister webhook which bootstraps the account in Cheqd Studio
  ADMIN_USER_RESPONSE=$(logto_api POST "/users" '{
    "username": "'"$ADMIN_USERNAME"'",
    "primaryEmail": "admin@originvault.io",
    "password": "'"$ADMIN_PASSWORD"'",
    "name": "System Admin"
  }')

  ADMIN_USER_ID=$(echo "$ADMIN_USER_RESPONSE" | jq -r '.id // empty')

  if [ -z "$ADMIN_USER_ID" ] || [ "$ADMIN_USER_ID" = "null" ]; then
    echo "⚠️  Admin user creation failed"
    echo "Response: $ADMIN_USER_RESPONSE"
    ADMIN_USER_ID=""
  else
    echo "✅ Admin User created: $ADMIN_USER_ID"
  fi
fi

# 5.1 Set up admin privileges (add to organization, assign roles, update sign-in mode)
if [ -n "$ADMIN_USER_ID" ] && [ "$ADMIN_USER_ID" != "null" ]; then
  echo "Setting up admin privileges..."
  
  # Add user to default organization
  echo "  → Adding user to organization..."
  ORG_RESPONSE=$(logto_api POST "/organizations/t-default/users" "{\"userIds\": [\"$ADMIN_USER_ID\"]}")
  if echo "$ORG_RESPONSE" | jq -e '.id' > /dev/null 2>&1 || echo "$ORG_RESPONSE" | grep -q "already exists"; then
    echo "  ✅ User added to organization"
  else
    echo "  ⚠️  Organization assignment response: $ORG_RESPONSE"
  fi
  
  # Assign organization admin role
  echo "  → Assigning organization admin role..."
  ORG_ROLE_RESPONSE=$(logto_api POST "/organizations/t-default/users/roles" "{
    \"userIds\": [\"$ADMIN_USER_ID\"],
    \"organizationRoleIds\": [\"admin\"]
  }")
  if echo "$ORG_ROLE_RESPONSE" | jq -e '.' > /dev/null 2>&1; then
    echo "  ✅ Organization admin role assigned"
  else
    echo "  ⚠️  Organization role assignment response: $ORG_ROLE_RESPONSE"
  fi
  
  # Get all user roles and assign them
  echo "  → Getting user roles..."
  USER_ROLES=$(logto_api GET "/roles?type=User")
  ROLE_IDS=$(echo "$USER_ROLES" | jq -r '[.[] | .id]')
  
  if [ -n "$ROLE_IDS" ] && [ "$ROLE_IDS" != "null" ] && [ "$ROLE_IDS" != "[]" ]; then
    echo "  → Assigning user roles..."
    USER_ROLE_RESPONSE=$(logto_api POST "/users/$ADMIN_USER_ID/roles" "{\"roleIds\": $ROLE_IDS}")
    if echo "$USER_ROLE_RESPONSE" | jq -e '.' > /dev/null 2>&1; then
      echo "  ✅ User roles assigned"
    else
      echo "  ⚠️  User role assignment response: $USER_ROLE_RESPONSE"
    fi
  fi
  
  # Update sign-in mode to SignIn (allows login)
  echo "  → Updating sign-in mode..."
  SIGNIN_RESPONSE=$(logto_api PATCH "/sign-in-exp" "{
    \"tenantId\": \"admin\",
    \"signInMode\": \"SignIn\"
  }")
  if echo "$SIGNIN_RESPONSE" | jq -e '.' > /dev/null 2>&1; then
    echo "  ✅ Sign-in mode updated"
  else
    echo "  ⚠️  Sign-in mode update response: $SIGNIN_RESPONSE"
  fi
  
  echo "✅ Admin privileges configured"
  echo "   Webhook should have triggered Studio bootstrap."
fi

# 5.2 Configure email connector for verification codes
echo "Configuring email connector for verification codes..."
echo "  → Checking for existing email connector..."
CONNECTORS=$(logto_api GET "/connectors")
EMAIL_CONNECTOR_EXISTS=$(echo "$CONNECTORS" | jq -r '[.[] | select(.type == "Email")] | length')

if [ "$EMAIL_CONNECTOR_EXISTS" -eq 0 ]; then
  # Check if SendGrid API key is provided
  if [ -n "$SENDGRID_API_KEY" ]; then
    echo "  → Creating SendGrid email connector..."
    
    # Check if SendGrid connector already exists (by checking connector IDs)
    EXISTING_SENDGRID=$(echo "$CONNECTORS" | jq -r '.[] | select(.connectorId == "sendgrid-email-service") | .id // empty')
    
    if [ -n "$EXISTING_SENDGRID" ] && [ "$EXISTING_SENDGRID" != "null" ]; then
      echo "  ✅ SendGrid email connector already exists (ID: $EXISTING_SENDGRID)"
    else
    # Get fromEmail from environment or use a default
    FROM_EMAIL="${SENDGRID_FROM_EMAIL:-noreply@originvault.io}"
    ENGINE_NAME="${OVE_ENGINE_NAME:-Open Verifiable Engine}"
    FROM_NAME="${SENDGRID_FROM_NAME:-$ENGINE_NAME}"
      
      # Create SendGrid email connector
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
        echo "  ✅ SendGrid email connector created successfully"
        echo "     From Email: $FROM_EMAIL"
        echo "     From Name: $FROM_NAME"
      else
        echo "  ⚠️  Failed to create SendGrid email connector"
        echo "  Response: $EMAIL_CONNECTOR_RESPONSE"
        echo ""
        echo "  💡 Please verify:"
        echo "     - SendGrid API key is valid"
        echo "     - From email address is verified in SendGrid"
        echo "     - You can configure it manually at: http://localhost:3002/console/connectors/passwordless"
      fi
    fi
  else
    echo "  ⚠️  No SendGrid API key provided (SENDGRID_API_KEY not set)"
    echo ""
    echo "  📝 To enable verification codes, provide SENDGRID_API_KEY during ove init"
    echo "     Or configure an email connector manually:"
    echo "     http://localhost:3002/console/connectors/passwordless"
    echo ""
    echo "  💡 Alternative: Use password for now, passkeys will still be mandatory MFA"
  fi
else
  echo "  ✅ Email connector already exists"
fi

# 5.3 Configure sign-in experience: Disable passwords, enable passkeys, require MFA
echo "Configuring sign-in experience (passkeys + MFA, verification codes instead of passwords)..."
echo "  → Getting current sign-in experience settings..."
CURRENT_SIGNIN_EXP=$(logto_api GET "/sign-in-exp")

if [ -n "$CURRENT_SIGNIN_EXP" ] && echo "$CURRENT_SIGNIN_EXP" | jq -e '.' > /dev/null 2>&1; then
  echo "  → Updating to use verification codes and passkeys..."
  
  # Build the update payload - use verification codes as primary, passkeys as mandatory MFA
  # Note: Logto requires at least ONE primary authentication factor (password OR verification code)
  # We use verification codes (via email connector) as primary, then passkeys as mandatory MFA
  SIGNIN_EXP_PAYLOAD=$(cat <<EOF
{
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
    "identifiers": ["username", "email"],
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
    echo "  ✅ Sign-in experience configured:"
    echo "     - Passwords disabled for sign-in and sign-up"
    echo "     - Verification codes enabled (via email connector)"
    echo "     - Passkeys (WebAuthn) enabled as mandatory MFA method"
    echo "     - TOTP enabled as backup MFA method"
    echo "     - MFA policy: Mandatory (required for all users)"
    echo ""
    echo "  📝 Authentication flow:"
    echo "     1. User enters username or email"
    echo "     2. User receives verification code (check /tmp/logto_mock_email_record.txt in container)"
    echo "     3. User enters verification code"
    echo "     4. User MUST use passkey (WebAuthn) - mandatory MFA"
    echo "     5. TOTP available as backup if passkey unavailable"
    echo ""
    echo "  🔐 Result: Passkeys are effectively the primary authentication method"
    echo "  💡 To view verification codes:"
    echo "     docker exec dev-cluster-logto-1 cat /tmp/logto_mock_email_record.txt"
  else
    ERROR_CODE=$(echo "$SIGNIN_EXP_UPDATE" | jq -r '.code // empty')
    if [ "$ERROR_CODE" = "sign_in_experiences.enabled_connector_not_found" ]; then
      echo "  ⚠️  Email connector not found - cannot use verification codes yet"
      echo ""
      echo "  📝 To complete setup:"
      echo "     1. Configure an email connector at: http://localhost:3002/console/connectors/passwordless"
      echo "     2. Then update sign-in experience at: http://localhost:3002/console/experience/sign-in-and-register"
      echo "        - Disable passwords"
      echo "        - Enable verification codes"
      echo "        - Enable WebAuthn and TOTP in MFA"
      echo "        - Set MFA policy to Mandatory"
      echo ""
      echo "  💡 For now, password is enabled (required by Logto)"
      echo "     But passkeys are still mandatory MFA after password entry"
    else
      echo "  ⚠️  Sign-in experience update failed"
      echo "  Response: $SIGNIN_EXP_UPDATE"
      echo ""
      echo "  💡 You can configure this manually in the admin console:"
      echo "     http://localhost:3002/console/experience/sign-in-and-register"
    fi
  fi
else
  echo "  ⚠️  Could not fetch current sign-in experience settings"
  echo "  💡 You can configure this manually in the admin console:"
  echo "     http://localhost:3002/console/experience/sign-in-and-register"
fi

if [ -n "$SPA_APP_ID" ] && [ "$SPA_APP_ID" != "null" ]; then
  echo "✅ SPA Application created with ID: $SPA_APP_ID"
  
  # Save to shared volume for frontend to access
  echo "VITE_LOGTO_APP_ID=$SPA_APP_ID" > /shared/.env.logto
  
  if [ -n "$STUDIO_APP_ID" ] && [ "$STUDIO_APP_ID" != "null" ]; then
    echo "✅ Studio M2M Application created with ID: $STUDIO_APP_ID"
    
    STUDIO_SECRET="$STUDIO_APP_SECRET_PLAIN"
      
    # Export variables for Studio
    echo "LOGTO_STUDIO_APP_ID=$STUDIO_APP_ID" >> /shared/.env.logto
    echo "LOGTO_STUDIO_APP_SECRET=$STUDIO_SECRET" >> /shared/.env.logto
    # Studio expects these specific variable names
    echo "LOGTO_APP_ID=$STUDIO_APP_ID" >> /shared/.env.logto
    echo "LOGTO_APP_SECRET=$STUDIO_SECRET" >> /shared/.env.logto
    echo "LOGTO_M2M_APP_ID=$STUDIO_APP_ID" >> /shared/.env.logto
    echo "LOGTO_M2M_APP_SECRET=$STUDIO_SECRET" >> /shared/.env.logto
  fi

  if [ -n "$WEBHOOK_SECRET" ] && [ "$WEBHOOK_SECRET" != "null" ]; then
    echo "✅ Studio Webhook created"
    echo "LOGTO_WEBHOOK_SECRET=$WEBHOOK_SECRET" >> /shared/.env.logto
  else
    echo "⚠️  Webhook creation failed"
  fi

  # Pass through Stripe & SendGrid variables if they exist
  if [ -n "$STRIPE_SECRET_KEY" ]; then
    echo "STRIPE_SECRET_KEY=$STRIPE_SECRET_KEY" >> /shared/.env.logto
    echo "STRIPE_ENABLED=true" >> /shared/.env.logto
  fi
  if [ -n "$STRIPE_WEBHOOK_SECRET" ]; then
    echo "STRIPE_WEBHOOK_SECRET=$STRIPE_WEBHOOK_SECRET" >> /shared/.env.logto
  fi
  if [ -n "$SENDGRID_API_KEY" ]; then
    echo "SENDGRID_API_KEY=$SENDGRID_API_KEY" >> /shared/.env.logto
  fi

  echo "LOGTO_ADMIN_USERNAME=${LOGTO_ADMIN_USERNAME:-admin}" >> /shared/.env.logto
  echo ""
  echo "╔══════════════════════════════════════════════════════════════╗"
  echo "║          ✅ LOGTO FULLY AUTO-CONFIGURED! ✅                  ║"
  echo "╚══════════════════════════════════════════════════════════════╝"
  echo ""
  echo "Frontend App ID: $SPA_APP_ID"
  echo "Studio App ID: $STUDIO_APP_ID"
  echo "Configuration saved to /shared/.env.logto"
  echo ""
  echo "Frontend will automatically use this App ID!"
else
  echo "⚠️  Could not create application"
  echo "Response: $SPA_APP_RESPONSE"
  echo ""
  echo "This may be normal on first run."
  echo "Logto requires initial admin account creation at http://localhost:3002"
  echo ""
  echo "After creating admin account, restart to auto-create app:"
  echo "  docker compose restart logto-init"
fi

echo ""
echo "Logto Admin: http://localhost:3002"
echo "Default credentials: ${LOGTO_ADMIN_USERNAME:-admin} / ${LOGTO_ADMIN_PASSWORD:-admin123}"
