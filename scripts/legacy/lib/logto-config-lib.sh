#!/bin/sh
# Logto Configuration and URL Handling Functions

# Configure URLs for frontend redirect URIs
configure_urls() {
  local frontend_url=""
  local tunnel_url=""
  local frontend_redirect_uris=""
  local frontend_post_logout_uris=""
  
  # Determine frontend URL (ngrok or localhost)
  frontend_url="${NGROK_FRONTEND_URL:-${VITE_PUBLIC_URL:-}}"

  # If NGROK_FRONTEND_DOMAIN is set, construct URL from it
  if [ -z "$frontend_url" ] && [ -n "$NGROK_FRONTEND_DOMAIN" ]; then
    # Construct URL from domain (add https:// if not present)
    if echo "$NGROK_FRONTEND_DOMAIN" | grep -qE '^https?://'; then
      frontend_url="$NGROK_FRONTEND_DOMAIN"
    else
      frontend_url="https://$NGROK_FRONTEND_DOMAIN"
    fi
  fi

  # Determine if we should add tunnel URL (when both NGROK_FRONTEND_DOMAIN and NGROK_TUNNEL_FRONTEND are set)
  if [ -n "$NGROK_FRONTEND_DOMAIN" ] && [ -n "$NGROK_TUNNEL_FRONTEND" ] && [ "$NGROK_TUNNEL_FRONTEND" != "false" ]; then
    # Construct tunnel URL from NGROK_TUNNEL_FRONTEND
    if echo "$NGROK_TUNNEL_FRONTEND" | grep -qE '^https?://'; then
      tunnel_url="$NGROK_TUNNEL_FRONTEND"
    else
      tunnel_url="https://$NGROK_TUNNEL_FRONTEND"
    fi
    echo "  [DEBUG] Tunnel URL detected: $tunnel_url" >&2
  fi

  if [ -z "$frontend_url" ]; then
    # Fallback to localhost URLs
    if [ -n "$tunnel_url" ]; then
      # Include tunnel URL as third option when both NGROK_FRONTEND_DOMAIN and NGROK_TUNNEL_FRONTEND are set
      frontend_redirect_uris="[\"http://localhost:5173/auth/callback\", \"http://put.localhost/auth/callback\", \"$tunnel_url/auth/callback\"]"
      frontend_post_logout_uris="[\"http://localhost:5173\", \"http://put.localhost\", \"$tunnel_url\"]"
      echo "✅ Using tunnel URL: $tunnel_url (localhost URLs also included)" >&2
    else
      frontend_redirect_uris='["http://localhost:5173/auth/callback", "http://put.localhost/auth/callback"]'
      frontend_post_logout_uris='["http://localhost:5173", "http://put.localhost"]'
    fi
  else
    # Include both ngrok URL and localhost URLs for flexibility
    if [ -n "$tunnel_url" ]; then
      # Include tunnel URL as third option when both NGROK_FRONTEND_DOMAIN and NGROK_TUNNEL_FRONTEND are set
      frontend_redirect_uris="[\"$frontend_url/auth/callback\", \"http://localhost:5173/auth/callback\", \"http://put.localhost/auth/callback\", \"$tunnel_url/auth/callback\"]"
      frontend_post_logout_uris="[\"$frontend_url\", \"http://localhost:5173\", \"http://put.localhost\", \"$tunnel_url\"]"
      echo "✅ Using ngrok frontend URL: $frontend_url and tunnel URL: $tunnel_url (localhost URLs also included)" >&2
    else
      frontend_redirect_uris="[\"$frontend_url/auth/callback\", \"http://localhost:5173/auth/callback\", \"http://put.localhost/auth/callback\"]"
      frontend_post_logout_uris="[\"$frontend_url\", \"http://localhost:5173\", \"http://put.localhost\"]"
      echo "✅ Using ngrok frontend URL: $frontend_url (localhost URLs also included)" >&2
    fi
  fi
  
  # Export for use by other functions
  export FRONTEND_REDIRECT_URIS="$frontend_redirect_uris"
  export FRONTEND_POST_LOGOUT_URIS="$frontend_post_logout_uris"
  export FRONTEND_URL="$frontend_url"
}

# Save configuration to /shared/.env.logto and Vault
save_configuration() {
  local spa_app_id="$1"
  local studio_app_id="$2"
  local studio_app_secret="$3"
  local webhook_secret="$4"
  local default_role_id="$5"
  local testnet_role_id="$6"
  local mainnet_role_id="$7"
  local feedback_admin_role_id="$8"
  
  if [ -z "$spa_app_id" ] || [ "$spa_app_id" = "null" ]; then
    echo "⚠️  Cannot save configuration: SPA App ID is missing" >&2
    return 1
  fi
  
  echo "✅ SPA Application created with ID: $spa_app_id" >&2
  echo "  [DEBUG] Saving to /shared/.env.logto" >&2
  
  # Save to shared volume for frontend to access
  # NOTE: Original uses > to overwrite (line 877), even though role IDs were written earlier
  # This matches the original behavior exactly
  echo "VITE_LOGTO_APP_ID=$spa_app_id" > /shared/.env.logto
  echo "  [DEBUG] Wrote: VITE_LOGTO_APP_ID=$spa_app_id" >&2
  
  if [ -n "$studio_app_id" ] && [ "$studio_app_id" != "null" ]; then
    echo "✅ Studio M2M Application created with ID: $studio_app_id" >&2
    
    STUDIO_SECRET="$studio_app_secret"
      
    # Export variables for Studio
    echo "LOGTO_STUDIO_APP_ID=$studio_app_id" >> /shared/.env.logto
    echo "LOGTO_STUDIO_APP_SECRET=$STUDIO_SECRET" >> /shared/.env.logto
    # Studio expects these specific variable names
    echo "LOGTO_APP_ID=$studio_app_id" >> /shared/.env.logto
    echo "LOGTO_APP_SECRET=$STUDIO_SECRET" >> /shared/.env.logto
    echo "LOGTO_M2M_APP_ID=$studio_app_id" >> /shared/.env.logto
    echo "LOGTO_M2M_APP_SECRET=$STUDIO_SECRET" >> /shared/.env.logto
  fi

  # Write role IDs to /shared/.env.logto (they were overwritten by SPA app ID above)
  # Studio needs these for bootstrap, so they must be in the file
  if [ -n "$default_role_id" ] && [ "$default_role_id" != "null" ] && [ "$default_role_id" != "" ]; then
    echo "LOGTO_DEFAULT_ROLE_ID=$default_role_id" >> /shared/.env.logto
    echo "  [DEBUG] Wrote: LOGTO_DEFAULT_ROLE_ID=$default_role_id" >&2
  fi
  
  if [ -n "$testnet_role_id" ] && [ "$testnet_role_id" != "null" ] && [ "$testnet_role_id" != "" ]; then
    echo "LOGTO_TESTNET_ROLE_ID=$testnet_role_id" >> /shared/.env.logto
    echo "  [DEBUG] Wrote: LOGTO_TESTNET_ROLE_ID=$testnet_role_id" >&2
  fi
  
  if [ -n "$mainnet_role_id" ] && [ "$mainnet_role_id" != "null" ] && [ "$mainnet_role_id" != "" ]; then
    echo "LOGTO_MAINNET_ROLE_ID=$mainnet_role_id" >> /shared/.env.logto
    echo "  [DEBUG] Wrote: LOGTO_MAINNET_ROLE_ID=$mainnet_role_id" >&2
  fi
  
  if [ -n "$feedback_admin_role_id" ] && [ "$feedback_admin_role_id" != "null" ] && [ "$feedback_admin_role_id" != "" ]; then
    echo "LOGTO_FEEDBACK_ADMIN_ROLE_ID=$feedback_admin_role_id" >> /shared/.env.logto
    echo "  [DEBUG] Wrote: LOGTO_FEEDBACK_ADMIN_ROLE_ID=$feedback_admin_role_id" >&2
  fi

  # Try to get webhook secret from multiple sources
  if [ -z "$webhook_secret" ] || [ "$webhook_secret" = "null" ] || [ "$webhook_secret" = "" ]; then
    # Fallback: Check if webhook secret is provided as environment variable
    if [ -n "$LOGTO_WEBHOOK_SECRET" ]; then
      webhook_secret="$LOGTO_WEBHOOK_SECRET"
      echo "  → Using webhook secret from environment variable" >&2
    fi
  fi
  
  if [ -n "$webhook_secret" ] && [ "$webhook_secret" != "null" ] && [ "$webhook_secret" != "" ]; then
    echo "✅ Studio Webhook created" >&2
    echo "LOGTO_WEBHOOK_SECRET=$webhook_secret" >> /shared/.env.logto
    echo "  [DEBUG] Wrote: LOGTO_WEBHOOK_SECRET=$webhook_secret" >&2
    echo "  ℹ️  Webhook secret was already stored in Vault earlier (if Vault was accessible)" >&2
  else
    echo "⚠️  Webhook creation failed or no secret returned" >&2
    echo "  [DEBUG] WEBHOOK_SECRET=$webhook_secret" >&2
    echo "  💡 If you know the webhook secret, you can set LOGTO_WEBHOOK_SECRET environment variable" >&2
    echo "     or manually add it to /shared/.env.logto as: LOGTO_WEBHOOK_SECRET=your-secret-here" >&2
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
  
  # Save ngrok URLs if they were used
  if [ -n "$FRONTEND_URL" ]; then
    echo "NGROK_FRONTEND_URL=$FRONTEND_URL" >> /shared/.env.logto
  fi
  if [ -n "$STUDIO_URL" ]; then
    echo "NGROK_STUDIO_URL=$STUDIO_URL" >> /shared/.env.logto
  fi
  if [ -n "$BACKEND_URL" ]; then
    echo "NGROK_BACKEND_URL=$BACKEND_URL" >> /shared/.env.logto
  fi
  
  echo "" >&2
  echo "╔══════════════════════════════════════════════════════════════╗" >&2
  echo "║          ✅ LOGTO FULLY AUTO-CONFIGURED! ✅                  ║" >&2
  echo "╚══════════════════════════════════════════════════════════════╝" >&2
  echo "" >&2
  echo "Frontend App ID: $spa_app_id" >&2
  echo "Studio App ID: $studio_app_id" >&2
  echo "Configuration saved to /shared/.env.logto" >&2
  echo "" >&2
  if [ -n "$FRONTEND_URL" ] || [ -n "$STUDIO_URL" ] || [ -n "$BACKEND_URL" ]; then
    echo "🌐 Ngrok URLs configured:" >&2
    [ -n "$FRONTEND_URL" ] && echo "   Frontend: $FRONTEND_URL"
    [ -n "$STUDIO_URL" ] && echo "   Studio: $STUDIO_URL"
    [ -n "$BACKEND_URL" ] && echo "   Backend: $BACKEND_URL"
    echo "" >&2
  fi
  echo "Frontend will automatically use this App ID!" >&2
}

