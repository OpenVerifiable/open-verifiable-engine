#!/bin/sh
# Logto Webhook Creation and Management Functions

# Create webhook for Studio Bootstrap
create_webhook() {
  local studio_webhook_url="${1:-http://studio-node:3004/webhooks/logto}"
  local webhook_id=""
  local webhook_secret=""
  
  echo "Creating Studio Webhook..." >&2
  echo "  [DEBUG] Webhook URL: $studio_webhook_url" >&2
  echo "✅ Using Studio Node webhook endpoint: $studio_webhook_url" >&2

  # Check for existing webhooks with the same name
  echo "  → Checking for existing webhooks..." >&2
  EXISTING_WEBHOOKS=$(logto_api GET "/hooks" | jq -r ".[] | select(.name == \"Studio Bootstrap\") | .id")
  EXISTING_WEBHOOK_ID=""
  if [ -n "$EXISTING_WEBHOOKS" ]; then
    # Get the first existing webhook ID
    EXISTING_WEBHOOK_ID=$(echo "$EXISTING_WEBHOOKS" | head -1)
    if [ -n "$EXISTING_WEBHOOK_ID" ] && [ "$EXISTING_WEBHOOK_ID" != "null" ]; then
      echo "  → Found existing webhook: $EXISTING_WEBHOOK_ID" >&2
      echo "  → Retrieving signing key from existing webhook..." >&2
      EXISTING_WEBHOOK_DETAILS=$(logto_api GET "/hooks/$EXISTING_WEBHOOK_ID")
      EXISTING_SECRET=$(echo "$EXISTING_WEBHOOK_DETAILS" | jq -r '.signingKey // .secret // empty')
      if [ -n "$EXISTING_SECRET" ] && [ "$EXISTING_SECRET" != "null" ] && [ "$EXISTING_SECRET" != "" ]; then
        webhook_secret="$EXISTING_SECRET"
        webhook_id="$EXISTING_WEBHOOK_ID"
        echo "  ✅ Retrieved signing key from existing webhook" >&2
        echo "  → Keeping existing webhook (not deleting)" >&2
      else
        echo "  ⚠️  Could not retrieve signing key from existing webhook, will create new one" >&2
        # Delete existing webhooks to create a fresh one
        echo "$EXISTING_WEBHOOKS" | while read -r wh_id; do
          if [ -n "$wh_id" ] && [ "$wh_id" != "null" ]; then
            echo "  → Deleting existing webhook: $wh_id" >&2
            logto_api DELETE "/hooks/$wh_id" > /dev/null 2>&1 || true
          fi
        done
      fi
    fi
  fi

  # Only create webhook if we don't already have one with a secret
  if [ -z "$webhook_id" ] || [ "$webhook_id" = "null" ] || [ -z "$webhook_secret" ] || [ "$webhook_secret" = "null" ]; then
    WEBHOOK_RESPONSE=$(logto_api POST "/hooks" "{
      \"name\": \"Studio Bootstrap\",
      \"events\": [\"PostRegister\"],
      \"config\": {
        \"url\": \"$studio_webhook_url\",
        \"headers\": {},
        \"retries\": 3
      }
    }")

    webhook_secret=$(echo "$WEBHOOK_RESPONSE" | jq -r '.signingKey // .secret // empty')
    webhook_id=$(echo "$WEBHOOK_RESPONSE" | jq -r '.id // empty')
  fi

  if [ -n "$webhook_id" ] && [ "$webhook_id" != "null" ]; then
    echo "  ✅ Webhook created with ID: $webhook_id" >&2
    
    # If signing key wasn't in creation response, try to GET it from the webhook
    if [ -z "$webhook_secret" ] || [ "$webhook_secret" = "null" ] || [ "$webhook_secret" = "" ]; then
      echo "  → Signing key not in creation response, fetching webhook details..." >&2
      WEBHOOK_DETAILS=$(logto_api GET "/hooks/$webhook_id")
      webhook_secret=$(echo "$WEBHOOK_DETAILS" | jq -r '.signingKey // .secret // empty')
      
      if [ -n "$webhook_secret" ] && [ "$webhook_secret" != "null" ] && [ "$webhook_secret" != "" ]; then
        echo "  ✅ Webhook signing key obtained from GET request" >&2
      else
        echo "  ⚠️  Signing key still not found, trying database query..." >&2
        # Try to get signing key from database (similar to how we handle app secrets)
        DB_SECRET=$(PGPASSWORD=password psql -h postgres -U postgres -d logto -t -c "SELECT signing_key FROM hooks WHERE id = '$webhook_id' LIMIT 1;" 2>/dev/null | tr -d ' ' || echo "")
        if [ -n "$DB_SECRET" ] && [ "$DB_SECRET" != "" ]; then
          webhook_secret="$DB_SECRET"
          echo "  ✅ Webhook signing key obtained from database" >&2
        else
          echo "  ⚠️  Could not retrieve signing key from API or database" >&2
          echo "  [DEBUG] Webhook details response: $WEBHOOK_DETAILS" >&2
        fi
      fi
    else
      echo "  ✅ Webhook signing key obtained from creation response" >&2
    fi
    
    echo "  [DEBUG] Full response: $WEBHOOK_RESPONSE" >&2
  else
    echo "  ⚠️  Failed to create webhook" >&2
    echo "  [DEBUG] Response: $WEBHOOK_RESPONSE" >&2
    
    # Try to find existing webhook by name
    echo "  → Checking for existing webhook..." >&2
    EXISTING_WEBHOOK=$(logto_api GET "/hooks" | jq -r ".[] | select(.name == \"Studio Bootstrap\") | .id" | head -1)
    if [ -n "$EXISTING_WEBHOOK" ] && [ "$EXISTING_WEBHOOK" != "null" ]; then
      webhook_id="$EXISTING_WEBHOOK"
      echo "  ✅ Found existing webhook with ID: $webhook_id" >&2
      WEBHOOK_DETAILS=$(logto_api GET "/hooks/$webhook_id")
      webhook_secret=$(echo "$WEBHOOK_DETAILS" | jq -r '.signingKey // .secret // empty')
      if [ -n "$webhook_secret" ] && [ "$webhook_secret" != "null" ] && [ "$webhook_secret" != "" ]; then
        echo "  ✅ Webhook signing key obtained from existing webhook" >&2
      else
        echo "  ⚠️  Could not get signing key from existing webhook" >&2
      fi
    fi
  fi
  
  # Store webhook secret in Vault immediately after retrieval (for studio-node)
  if [ -n "$webhook_secret" ] && [ "$webhook_secret" != "null" ] && [ "$webhook_secret" != "" ]; then
    echo "  → Storing LOGTO_WEBHOOK_SECRET in Vault..." >&2
    
    # Check Vault availability with retries
    VAULT_READY_FOR_WEBHOOK=false
    for i in 1 2 3 4 5; do
      if curl -s -f -H "X-Vault-Token: $VAULT_TOKEN" "$VAULT_ADDR/v1/sys/health" > /dev/null 2>&1; then
        VAULT_READY_FOR_WEBHOOK=true
        break
      fi
      echo "    Waiting for Vault... ($i/5)" >&2
      sleep 2
    done
    
    if [ "$VAULT_READY_FOR_WEBHOOK" = true ]; then
      vault_upsert "ove/config" "LOGTO_WEBHOOK_SECRET" "$webhook_secret"
      echo "  ✅ LOGTO_WEBHOOK_SECRET stored in Vault successfully" >&2
      echo "  [DEBUG] Secret length: ${#webhook_secret} characters" >&2
    else
      echo "  ⚠️  Vault not accessible after retries - webhook secret will be stored in .env.logto only" >&2
      echo "  💡 studio-node will try to read from /shared/.env.logto as fallback" >&2
    fi
  else
    echo "  ⚠️  Webhook secret is empty - cannot store in Vault" >&2
  fi
  
  # Return webhook_id|webhook_secret (caller can parse)
  echo "$webhook_id|$webhook_secret"
}

