#!/bin/sh
# Logto Application Creation Functions
# Handles creation of SPA, Studio M2M, and Backend M2M applications

# Create SPA application (for Frontend)
create_spa_application() {
  local frontend_redirect_uris="$1"
  local frontend_post_logout_uris="$2"
  local spa_app_id=""
  
  echo "Creating SPA application..." >&2
  echo "  [DEBUG] Redirect URIs: $frontend_redirect_uris" >&2

  # Check for existing apps with same name first
  EXISTING_APPS=$(logto_api GET "/applications")
  EXISTING_APP_IDS=$(echo "$EXISTING_APPS" | jq -r '.[] | select(.name == "Open Verifiable PUT") | .id' | grep -v "^null$" | grep -v "^$" | tr '\n' ' ')

  if [ -n "$EXISTING_APP_IDS" ]; then
    echo "  ℹ️  Found existing app(s) with same name" >&2
    FIRST_APP=true
    for app_id in $EXISTING_APP_IDS; do
      if [ -n "$app_id" ] && [ "$app_id" != "null" ]; then
        if [ "$FIRST_APP" = "true" ]; then
          # Keep the first one and update it
          echo "    - Keeping and updating App ID: $app_id" >&2
          echo "  → Updating redirect URIs to include ngrok URLs..." >&2
          
          # Update the existing app's redirect URIs
          echo "  [DEBUG] Updating app with redirect URIs: $frontend_redirect_uris" >&2
          echo "  [DEBUG] Updating app with post-logout URIs: $frontend_post_logout_uris" >&2
          
          UPDATE_RESPONSE=$(logto_api PATCH "/applications/$app_id" "{
            \"oidcClientMetadata\": {
              \"redirectUris\": $frontend_redirect_uris,
              \"postLogoutRedirectUris\": $frontend_post_logout_uris
            }
          }")
          
          # Verify the update was successful by checking the response
          if echo "$UPDATE_RESPONSE" | jq -e '.id' > /dev/null 2>&1; then
            # Double-check the URIs were actually updated
            UPDATED_REDIRECT_URIS=$(echo "$UPDATE_RESPONSE" | jq -r '.oidcClientMetadata.redirectUris // empty')
            UPDATED_POST_LOGOUT_URIS=$(echo "$UPDATE_RESPONSE" | jq -r '.oidcClientMetadata.postLogoutRedirectUris // empty')
            
            REDIRECT_COUNT=$(echo "$UPDATED_REDIRECT_URIS" | jq '. | length' 2>/dev/null || echo "0")
            POST_LOGOUT_COUNT=$(echo "$UPDATED_POST_LOGOUT_URIS" | jq '. | length' 2>/dev/null || echo "0")
            
            echo "  ✅ Updated existing app redirect URIs" >&2
            echo "  [DEBUG] Redirect URIs count: $REDIRECT_COUNT" >&2
            echo "  [DEBUG] Post-logout URIs count: $POST_LOGOUT_COUNT" >&2
            echo "  [DEBUG] Updated redirect URIs: $UPDATED_REDIRECT_URIS" >&2
            echo "  [DEBUG] Updated post-logout URIs: $UPDATED_POST_LOGOUT_URIS" >&2
            spa_app_id="$app_id"
          else
            echo "  ⚠️  Failed to update existing app" >&2
            echo "  [DEBUG] Update response: $UPDATE_RESPONSE" >&2
            echo "  💡 Will attempt to create new app or you may need to update manually" >&2
            spa_app_id=""
          fi
          FIRST_APP=false
        else
          # Delete duplicate apps
          echo "    - Deleting duplicate App ID: $app_id" >&2
          DELETE_RESPONSE=$(logto_api DELETE "/applications/$app_id" "" 2>&1)
          # DELETE typically returns 204 No Content (empty body) on success
          if [ -z "$DELETE_RESPONSE" ] || echo "$DELETE_RESPONSE" | grep -q "204\|200"; then
            echo "  ✅ Deleted duplicate app" >&2
          else
            echo "  ⚠️  Delete response: $DELETE_RESPONSE" >&2
            echo "  💡 App may have been deleted or doesn't exist" >&2
          fi
        fi
      fi
    done
  fi

  # Create new app if we don't have one
  if [ -z "$spa_app_id" ] || [ "$spa_app_id" = "null" ]; then
    SPA_APP_RESPONSE=$(logto_api POST "/applications" "{
      \"name\": \"Open Verifiable PUT\",
      \"type\": \"SPA\",
      \"oidcClientMetadata\": {
        \"redirectUris\": $frontend_redirect_uris,
        \"postLogoutRedirectUris\": $frontend_post_logout_uris
      }
    }")

    spa_app_id=$(echo "$SPA_APP_RESPONSE" | jq -r '.id // empty')
    if [ -n "$spa_app_id" ] && [ "$spa_app_id" != "null" ]; then
      echo "  ✅ SPA App created with ID: $spa_app_id" >&2
      echo "  [DEBUG] Full response: $SPA_APP_RESPONSE" >&2
    else
      echo "  ⚠️  Failed to create SPA app" >&2
      echo "  [DEBUG] Response: $SPA_APP_RESPONSE" >&2
    fi
  fi
  
  # Return only the app ID (to stdout)
  echo "$spa_app_id"
}

# Create Machine-to-Machine application (for Cheqd Studio)
create_studio_m2m_application() {
  local studio_app_id=""
  local studio_app_secret=""
  
  echo "Creating Cheqd Studio M2M application..." >&2
  STUDIO_APP_RESPONSE=$(logto_api POST "/applications" '{
    "name": "Cheqd Studio Service",
    "type": "MachineToMachine",
    "oidcClientMetadata": {
      "redirectUris": [],
      "postLogoutRedirectUris": []
    }
  }')

  studio_app_id=$(echo "$STUDIO_APP_RESPONSE" | jq -r '.id // empty')
  if [ -n "$studio_app_id" ] && [ "$studio_app_id" != "null" ]; then
    echo "  ✅ Studio M2M App created with ID: $studio_app_id" >&2
    echo "  [DEBUG] Full response: $STUDIO_APP_RESPONSE" >&2
  else
    echo "  ⚠️  Failed to create Studio M2M app" >&2
    echo "  [DEBUG] Response: $STUDIO_APP_RESPONSE" >&2
  fi

  # Force-set a known secret for Studio because API returns hashed/internal secret
  studio_app_secret="cheqd_studio_secret_$(date +%s)"
  if [ -n "$studio_app_id" ]; then
    echo "Force-setting secret for Studio App ($studio_app_id)..." >&2
    PGPASSWORD=password psql -h postgres -U postgres -d logto -c "UPDATE applications SET secret = '$studio_app_secret' WHERE id = '$studio_app_id';" > /dev/null 2>&1
  fi
  
  # Return both ID and secret (caller can parse or we use global vars)
  echo "$studio_app_id|$studio_app_secret"
}

# Create Machine-to-Machine application (for server-cloud/backend)
create_backend_m2m_application() {
  local backend_app_id=""
  local backend_app_secret=""
  
  echo "Creating server-cloud M2M application..."
  BACKEND_APP_RESPONSE=$(logto_api POST "/applications" '{
    "name": "Open Verifiable Backend Service",
    "type": "MachineToMachine",
    "oidcClientMetadata": {
      "redirectUris": [],
      "postLogoutRedirectUris": []
    }
  }')

  backend_app_id=$(echo "$BACKEND_APP_RESPONSE" | jq -r '.id // empty')
  if [ -n "$backend_app_id" ] && [ "$backend_app_id" != "null" ]; then
    echo "  ✅ Backend M2M App created with ID: $backend_app_id"
    echo "  [DEBUG] Full response: $BACKEND_APP_RESPONSE"
  else
    echo "  ⚠️  Failed to create Backend M2M app"
    echo "  [DEBUG] Response: $BACKEND_APP_RESPONSE"
  fi

  # Force-set a known secret for Backend because API returns hashed/internal secret
  backend_app_secret="ove_backend_secret_$(date +%s)"
  if [ -n "$backend_app_id" ]; then
    echo "Force-setting secret for Backend App ($backend_app_id)..."
    PGPASSWORD=password psql -h postgres -U postgres -d logto -c "UPDATE applications SET secret = '$backend_app_secret' WHERE id = '$backend_app_id';" > /dev/null
  fi
  
  # Return both ID and secret
  echo "$backend_app_id|$backend_app_secret"
}

