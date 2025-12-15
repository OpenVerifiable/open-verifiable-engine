#!/bin/sh
# Mock utilities for testing init-logto.sh libraries

# Mock curl responses
MOCK_CURL_SUCCESS='{"id":"test-id","name":"Test"}'
MOCK_CURL_ERROR='{"error":"Not found"}'
MOCK_CURL_EMPTY='{}'

# Mock psql responses
MOCK_PSQL_SUCCESS='1'
MOCK_PSQL_EMPTY=''

# Mock jq responses
MOCK_JQ_ID='test-id-123'
MOCK_JQ_EMPTY=''

# Setup mock environment
setup_mocks() {
  # Create temporary directory for test files
  export TEST_TMPDIR=$(mktemp -d)
  export TEST_VAULT_ADDR="http://test-vault:8200"
  export TEST_VAULT_TOKEN="test-token"
  export TEST_LOGTO_URL="http://test-logto:3001"
  export TEST_SHARED_DIR="$TEST_TMPDIR/shared"
  mkdir -p "$TEST_SHARED_DIR"
  
  # Mock curl function
  mock_curl() {
    local method="$1"
    local url="$2"
    local data="${3:-}"
    local headers="${4:-}"
    
    # Check if we should return an error
    if echo "$url" | grep -q "error"; then
      echo "$MOCK_CURL_ERROR"
      return 1
    fi
    
    # Return mock response based on endpoint
    if echo "$url" | grep -q "/api/applications"; then
      echo "$MOCK_CURL_SUCCESS"
    elif echo "$url" | grep -q "/api/hooks"; then
      echo '{"id":"webhook-123","signingKey":"webhook-secret-abc"}'
    elif echo "$url" | grep -q "/api/resources"; then
      echo '{"id":"resource-123","indicator":"http://test"}'
    elif echo "$url" | grep -q "/api/roles"; then
      echo '{"id":"role-123","name":"Test Role"}'
    elif echo "$url" | grep -q "/api/users"; then
      echo '{"id":"user-123","username":"test"}'
    elif echo "$url" | grep -q "/api/connectors"; then
      echo '[]'
    elif echo "$url" | grep -q "/oidc/token"; then
      echo '{"access_token":"test-access-token-12345"}'
    elif echo "$url" | grep -q "/vault"; then
      echo '{"data":{"data":{}}}'
    else
      echo "$MOCK_CURL_SUCCESS"
    fi
    return 0
  }
  
  # Mock psql function
  mock_psql() {
    local db="$1"
    local query="$2"
    
    # Return mock response
    if echo "$query" | grep -q "SELECT.*FROM.*applications"; then
      echo "bootstrapper"
    elif echo "$query" | grep -q "SELECT.*FROM.*roles"; then
      echo "role-id-123"
    elif echo "$query" | grep -q "SELECT.*FROM.*identifier"; then
      echo ""  # Empty - DID doesn't exist
    else
      echo "$MOCK_PSQL_SUCCESS"
    fi
    return 0
  }
  
  # Mock jq function
  mock_jq() {
    local query="$1"
    local input="${2:-}"
    
    # Parse common jq queries
    if echo "$query" | grep -q "\.id"; then
      echo "$MOCK_JQ_ID"
    elif echo "$query" | grep -q "\.access_token"; then
      echo "test-access-token-12345"
    elif echo "$query" | grep -q "\.signingKey"; then
      echo "webhook-secret-abc"
    elif echo "$query" | grep -q "length"; then
      echo "0"
    elif echo "$query" | grep -q "select"; then
      echo "$MOCK_JQ_EMPTY"
    else
      echo "$input"
    fi
    return 0
  }
  
  # Mock wget function
  mock_wget() {
    local url="$1"
    # Always succeed for health checks
    return 0
  }
  
  # Note: export -f doesn't work in sh, so we'll use PATH override instead
  
  # Override commands in test environment
  export PATH="$TEST_TMPDIR/bin:$PATH"
  mkdir -p "$TEST_TMPDIR/bin"
  
  # Create mock binaries
  cat > "$TEST_TMPDIR/bin/curl" <<'EOF'
#!/bin/sh
mock_curl "$@"
EOF
  chmod +x "$TEST_TMPDIR/bin/curl"
  
  cat > "$TEST_TMPDIR/bin/psql" <<'EOF'
#!/bin/sh
mock_psql "$@"
EOF
  chmod +x "$TEST_TMPDIR/bin/psql"
  
  cat > "$TEST_TMPDIR/bin/jq" <<'EOF'
#!/bin/sh
mock_jq "$@"
EOF
  chmod +x "$TEST_TMPDIR/bin/jq"
  
  cat > "$TEST_TMPDIR/bin/wget" <<'EOF'
#!/bin/sh
mock_wget "$@"
EOF
  chmod +x "$TEST_TMPDIR/bin/wget"
}

# Cleanup mocks
cleanup_mocks() {
  if [ -n "$TEST_TMPDIR" ] && [ -d "$TEST_TMPDIR" ]; then
    rm -rf "$TEST_TMPDIR"
  fi
}

# Set mock response for specific command
set_mock_response() {
  local command="$1"
  local response="$2"
  
  case "$command" in
    curl)
      export MOCK_CURL_RESPONSE="$response"
      ;;
    psql)
      export MOCK_PSQL_RESPONSE="$response"
      ;;
    jq)
      export MOCK_JQ_RESPONSE="$response"
      ;;
  esac
}

# Verify API call was made
verify_api_call() {
  local method="$1"
  local endpoint="$2"
  local test_log="$TEST_TMPDIR/api_calls.log"
  
  if [ -f "$test_log" ]; then
    grep -q "$method.*$endpoint" "$test_log" && return 0
  fi
  return 1
}

# Record API call (for verification)
record_api_call() {
  local method="$1"
  local endpoint="$2"
  echo "$method $endpoint" >> "$TEST_TMPDIR/api_calls.log"
}

# Note: Functions are available when sourced, no need to export -f in sh

