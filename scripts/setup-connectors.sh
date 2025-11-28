#!/bin/bash

# Connector Setup Helper for Open Verifiable Engine
# This script guides you through setting up social connectors in Logto

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Configuration
COMPOSE_DIR="$(dirname "$0")/../tools/dev-cluster"
LOGTO_BASE_URL="http://localhost:3002"

# Functions
print_header() {
    echo -e "${PURPLE}╔════════════════════════════════════════════════════════════════╗${NC}"
    echo -e "${PURPLE}║  Social Connector Setup Helper                                ║${NC}"
    echo -e "${PURPLE}╚════════════════════════════════════════════════════════════════╝${NC}"
    echo ""
}

print_step() {
    echo -e "${BLUE}==>${NC} $1"
}

print_success() {
    echo -e "${GREEN}✓${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

print_info() {
    echo -e "${CYAN}ℹ${NC} $1"
}

# Available connectors and their setup info
declare -A CONNECTORS=(
    ["Google"]="https://console.cloud.google.com/apis/credentials"
    ["GitHub"]="https://github.com/settings/developers"
    ["Facebook"]="https://developers.facebook.com/apps"
    ["Discord"]="https://discord.com/developers/applications"
    ["Microsoft"]="https://portal.azure.com/#blade/Microsoft_AAD_RegisteredApps"
    ["Apple"]="https://developer.apple.com/account/resources/identifiers/list"
    ["Twitter"]="https://developer.twitter.com/en/portal/dashboard"
    ["LinkedIn"]="https://www.linkedin.com/developers/apps"
    ["Patreon"]="https://www.patreon.com/portal/registration/register-clients"
)

declare -A CONNECTOR_IDS=(
    ["Google"]="@logto/connector-google"
    ["GitHub"]="@logto/connector-github"
    ["Facebook"]="@logto/connector-facebook"
    ["Discord"]="@logto/connector-discord"
    ["Microsoft"]="@logto/connector-microsoft"
    ["Apple"]="@logto/connector-apple"
    ["Twitter"]="@logto/connector-twitter"
    ["LinkedIn"]="@logto/connector-linkedin"
    ["Patreon"]="@openverifiable/logto-connector-patreon"
)

show_connector_menu() {
    echo -e "${CYAN}Available Social Connectors:${NC}"
    echo ""
    echo "  1) Google - Sign in with Google accounts"
    echo "  2) GitHub - Sign in with GitHub accounts"
    echo "  3) Facebook - Sign in with Facebook accounts"
    echo "  4) Discord - Sign in with Discord accounts"
    echo "  5) Microsoft - Sign in with Microsoft/Azure AD accounts"
    echo "  6) Apple - Sign in with Apple ID"
    echo "  7) Twitter - Sign in with Twitter accounts"
    echo "  8) LinkedIn - Sign in with LinkedIn accounts"
    echo "  9) Patreon - Sign in with Patreon accounts"
    echo " 10) View Current Connectors"
    echo "  0) Exit"
    echo ""
}

get_app_secret() {
    cd "$COMPOSE_DIR"
    APP_SECRET=$(docker compose exec -T postgres bash -c "PGPASSWORD=password psql -A -t -U postgres -d originvault -c \"SELECT secret FROM applications WHERE id = 'm-admin';\"" 2>&1 | grep -v "attribute.*version" | tr -d ' \n\r')
    echo "$APP_SECRET"
}

get_access_token() {
    local APP_SECRET="$1"
    curl -s -X POST "$LOGTO_BASE_URL/oidc/token" \
      -H "Content-Type: application/x-www-form-urlencoded" \
      -d "grant_type=client_credentials" \
      -d "client_id=m-admin" \
      -d "client_secret=$APP_SECRET" \
      -d "resource=https://admin.logto.app/api" \
      -d "scope=all" | jq -r '.access_token'
}

show_current_connectors() {
    print_step "Fetching current connectors..."
    
    local APP_SECRET=$(get_app_secret)
    local ACCESS_TOKEN=$(get_access_token "$APP_SECRET")
    
    local CONNECTORS=$(curl -s -X GET "$LOGTO_BASE_URL/api/connectors" \
      -H "Authorization: Bearer $ACCESS_TOKEN")
    
    local COUNT=$(echo "$CONNECTORS" | jq 'length')
    
    if [ "$COUNT" = "0" ]; then
        print_warning "No social connectors configured yet"
    else
        print_success "Found $COUNT connector(s):"
        echo ""
        echo "$CONNECTORS" | jq -r '.[] | "  • \(.name.en // .connectorId) (\(.type))"'
    fi
    echo ""
}

configure_connector_via_api() {
    local PROVIDER="$1"
    local CLIENT_ID="$2"
    local CLIENT_SECRET="$3"
    local CONNECTOR_ID="${CONNECTOR_IDS[$PROVIDER]}"
    
    print_step "Configuring $PROVIDER connector in Logto..."
    
    local APP_SECRET=$(get_app_secret)
    local ACCESS_TOKEN=$(get_access_token "$APP_SECRET")
    
    # Create connector via API
    local RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$LOGTO_BASE_URL/api/connectors" \
      -H "Authorization: Bearer $ACCESS_TOKEN" \
      -H "Content-Type: application/json" \
      -d "{
        \"connectorId\": \"$CONNECTOR_ID\",
        \"config\": {
          \"clientId\": \"$CLIENT_ID\",
          \"clientSecret\": \"$CLIENT_SECRET\"
        }
      }")
    
    local HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
    local BODY=$(echo "$RESPONSE" | head -n -1)
    
    if [ "$HTTP_CODE" = "200" ] || [ "$HTTP_CODE" = "201" ]; then
        print_success "$PROVIDER connector configured successfully!"
        return 0 the fif
    else
        print_warning "Failed to configure connector (HTTP $HTTP_CODE)"
        echo "Response: $BODY"
        echo ""
        echo -e "${YELLOW}You can configure it manually at:${NC}"
        echo "http://localhost:3002/console/connectors/social"
        return 1
    fi
}

interactive_setup() {
    local PROVIDER="$1"
    local SETUP_URL="${CONNECTORS[$PROVIDER]}"
    
    clear
    echo -e "${PURPLE}╔════════════════════════════════════════════════════════════════╗${NC}"
    echo -e "${PURPLE}║  Setting up $PROVIDER Connector                                ║${NC}"
    echo -e "${PURPLE}╚════════════════════════════════════════════════════════════════╝${NC}"
    echo ""
    
    case "$PROVIDER" in
        "Google")
            echo -e "${CYAN}Let's set up Google sign-in! This takes about 5 minutes.${NC}"
            echo ""
            echo "We'll need to:"
            echo "  1. Create a Google Cloud Project (or use existing)"
            echo "  2. Enable Google+ API"
            echo "  3. Create OAuth credentials"
            echo "  4. Configure the connector"
            echo ""
            echo -e "${YELLOW}Press Enter to start...${NC}"
            read
            
            clear
            echo -e "${BLUE}Step 1/4: Access Google Cloud Console${NC}"
            echo ""
            echo "Opening Google Cloud Console in your browser..."
            echo "URL: https://console.cloud.google.com/apis/credentials"
            echo ""
            
            if command -v xdg-open > /dev/null; then
                xdg-open "$SETUP_URL" 2>/dev/null &
            elif command -v open > /dev/null; then
                open "$SETUP_URL" 2>/dev/null &
            fi
            
            echo "In the Google Cloud Console:"
            echo "  • Select a project (or create new)"
            echo "  • Project name suggestion: 'Open Verifiable Engine'"
            echo ""
            echo -e "${YELLOW}Press Enter when you're ready to continue...${NC}"
            read
            
            clear
            echo -e "${BLUE}Step 2/4: Enable Google+ API${NC}"
            echo ""
            echo "In Google Cloud Console:"
            echo "  1. Click 'APIs & Services' → 'Enable APIs and Services'"
            echo "  2. Search for 'Google+ API'"
            echo "  3. Click on it and press 'Enable'"
            echo ""
            echo -e "${YELLOW}Press Enter when API is enabled...${NC}"
            read
            
            clear
            echo -e "${BLUE}Step 3/4: Create OAuth Credentials${NC}"
            echo ""
            echo "In Google Cloud Console:"
            echo "  1. Go to 'Credentials' → 'Create Credentials' → 'OAuth client ID'"
            echo "  2. If prompted, configure OAuth consent screen:"
            echo "     • User Type: External"
            echo "     • App name: Open Verifiable PUT"
            echo "     • Your email for support and developer contact"
            echo "  3. Application type: Web application"
            echo "  4. Name: Open Verifiable PUT - Logto"
            echo "  5. Authorized redirect URIs → Add URI:"
            echo ""
            echo -e "${GREEN}     http://localhost:3001/callback/google-universal${NC}"
            echo ""
            echo "  6. Click 'Create'"
            echo ""
            echo -e "${YELLOW}Press Enter when credentials are created...${NC}"
            read
            
            clear
            echo -e "${BLUE}Step 4/4: Enter Credentials${NC}"
            echo ""
            echo "Now we need the credentials Google just created."
            echo ""
            echo -e "${CYAN}Enter your Google Client ID:${NC}"
            echo -e "${YELLOW}(looks like: xxxxx.apps.googleusercontent.com)${NC}"
            read -p "> " GOOGLE_CLIENT_ID
            
            if [ -z "$GOOGLE_CLIENT_ID" ]; then
                print_warning "Client ID cannot be empty"
                return 1
            fi
            
            echo ""
            echo -e "${CYAN}Enter your Google Client Secret:${NC}"
            echo -e "${YELLOW}(random string from Google)${NC}"
            read -s -p "> " GOOGLE_CLIENT_SECRET
            echo ""
            
            if [ -z "$GOOGLE_CLIENT_SECRET" ]; then
                print_warning "Client Secret cannot be empty"
                return 1
            fi
            
            echo ""
            print_step "Configuring Google connector..."
            
            if configure_connector_via_api "Google" "$GOOGLE_CLIENT_ID" "$GOOGLE_CLIENT_SECRET"; then
                echo ""
                print_success "Google sign-in is ready!"
                echo ""
                echo "Users can now sign in with their Google accounts 🎉"
            fi
            
            echo ""
            echo -e "${YELLOW}Press Enter to continue...${NC}"
            read
            ;;
        "GitHub")
            echo -e "${CYAN}Let's set up GitHub sign-in! This is quick - about 3 minutes.${NC}"
            echo ""
            echo "We'll need to:"
            echo "  1. Create a GitHub OAuth App"
            echo "  2. Get the Client ID and Secret"
            echo "  3. Configure the connector"
            echo ""
            echo -e "${YELLOW}Press Enter to start...${NC}"
            read
            
            clear
            echo -e "${BLUE}Step 1/3: Create GitHub OAuth App${NC}"
            echo ""
            echo "Opening GitHub Developer Settings in your browser..."
            echo "URL: https://github.com/settings/developers"
            echo ""
            
            if command -v xdg-open > /dev/null; then
                xdg-open "$SETUP_URL" 2>/dev/null &
            elif command -v open > /dev/null; then
                open "$SETUP_URL" 2>/dev/null &
            fi
            
            echo "In GitHub:"
            echo "  1. Click 'OAuth Apps' → 'New OAuth App'"
            echo "  2. Fill in the form:"
            echo ""
            echo "     Application name: Open Verifiable PUT"
            echo "     Homepage URL: http://localhost:5173"
            echo "     Authorization callback URL:"
            echo -e "     ${GREEN}http://localhost:3001/callback/github-universal${NC}"
            echo ""
            echo "  3. Click 'Register application'"
            echo ""
            echo -e "${YELLOW}Press Enter when the app is registered...${NC}"
            read
            
            clear
            echo -e "${BLUE}Step 2/3: Generate Client Secret${NC}"
            echo ""
            echo "In your GitHub OAuth App page:"
            echo "  1. Click 'Generate a new client secret'"
            echo "  2. Copy it immediately (it won't be shown again!)"
            echo ""
            echo -e "${YELLOW}Press Enter when you have the secret ready...${NC}"
            read
            
            clear
            echo -e "${BLUE}Step 3/3: Enter Credentials${NC}"
            echo ""
            echo "Now let's configure the connector with your GitHub credentials."
            echo ""
            echo -e "${CYAN}Enter your GitHub Client ID:${NC}"
            echo -e "${YELLOW}(shown at the top of your OAuth App page)${NC}"
            read -p "> " GITHUB_CLIENT_ID
            
            if [ -z "$GITHUB_CLIENT_ID" ]; then
                print_warning "Client ID cannot be empty"
                return 1
            fi
            
            echo ""
            echo -e "${CYAN}Enter your GitHub Client Secret:${NC}"
            echo -e "${YELLOW}(the secret you just generated)${NC}"
            read -s -p "> " GITHUB_CLIENT_SECRET
            echo ""
            
            if [ -z "$GITHUB_CLIENT_SECRET" ]; then
                print_warning "Client Secret cannot be empty"
                return 1
            fi
            
            echo ""
            print_step "Configuring GitHub connector..."
            
            if configure_connector_via_api "GitHub" "$GITHUB_CLIENT_ID" "$GITHUB_CLIENT_SECRET"; then
                echo ""
                print_success "GitHub sign-in is ready!"
                echo ""
                echo "Users can now sign in with their GitHub accounts 🎉"
            fi
            
            echo ""
            echo -e "${YELLOW}Press Enter to continue...${NC}"
            read
            ;;
        "Discord")
            echo -e "${CYAN}Let's set up Discord sign-in! Quick setup - about 3 minutes.${NC}"
            echo ""
            echo "We'll need to:"
            echo "  1. Create a Discord Application"
            echo "  2. Get OAuth2 credentials"
            echo "  3. Add redirect URI"
            echo "  4. Configure the connector"
            echo ""
            echo -e "${YELLOW}Press Enter to start...${NC}"
            read
            
            clear
            echo -e "${BLUE}Step 1/4: Create Discord Application${NC}"
            echo ""
            echo "Opening Discord Developer Portal in your browser..."
            echo "URL: https://discord.com/developers/applications"
            echo ""
            
            if command -v xdg-open > /dev/null; then
                xdg-open "$SETUP_URL" 2>/dev/null &
            elif command -v open > /dev/null; then
                open "$SETUP_URL" 2>/dev/null &
            fi
            
            echo "In Discord Developer Portal:"
            echo "  1. Click 'New Application'"
            echo "  2. Name: Open Verifiable PUT"
            echo "  3. Accept Terms → 'Create'"
            echo ""
            echo -e "${YELLOW}Press Enter when application is created...${NC}"
            read
            
            clear
            echo -e "${BLUE}Step 2/4: Get OAuth2 Credentials${NC}"
            echo ""
            echo "In your Discord Application:"
            echo "  1. Click 'OAuth2' in the sidebar"
            echo "  2. You'll see the Client ID at the top"
            echo "  3. Click 'Reset Secret' to generate a Client Secret"
            echo "  4. Copy both values (we'll enter them in a moment)"
            echo ""
            echo -e "${YELLOW}Press Enter when you have the credentials...${NC}"
            read
            
            clear
            echo -e "${BLUE}Step 3/4: Add Redirect URI${NC}"
            echo ""
            echo "Still in the OAuth2 section:"
            echo "  1. Scroll to 'Redirects' section"
            echo "  2. Click 'Add Redirect'"
            echo "  3. Enter this URL:"
            echo ""
            echo -e "     ${GREEN}http://localhost:3001/callback/discord-universal${NC}"
            echo ""
            echo "  4. Click 'Save Changes'"
            echo ""
            echo -e "${YELLOW}Press Enter when redirect is saved...${NC}"
            read
            
            clear
            echo -e "${BLUE}Step 4/4: Enter Credentials${NC}"
            echo ""
            echo "Now let's configure the connector."
            echo ""
            echo -e "${CYAN}Enter your Discord Client ID:${NC}"
            read -p "> " DISCORD_CLIENT_ID
            
            if [ -z "$DISCORD_CLIENT_ID" ]; then
                print_warning "Client ID cannot be empty"
                return 1
            fi
            
            echo ""
            echo -e "${CYAN}Enter your Discord Client Secret:${NC}"
            read -s -p "> " DISCORD_CLIENT_SECRET
            echo ""
            
            if [ -z "$DISCORD_CLIENT_SECRET" ]; then
                print_warning "Client Secret cannot be empty"
                return 1
            fi
            
            echo ""
            print_step "Configuring Discord connector..."
            
            if configure_connector_via_api "Discord" "$DISCORD_CLIENT_ID" "$DISCORD_CLIENT_SECRET"; then
                echo ""
                print_success "Discord sign-in is ready!"
                echo ""
                echo "Users can now sign in with their Discord accounts 🎉"
            fi
            
            echo ""
            echo -e "${YELLOW}Press Enter to continue...${NC}"
            read
            ;;
        "Patreon")
            echo -e "${CYAN}Let's set up Patreon sign-in! This is for creators to connect their Patreon accounts.${NC}"
            echo ""
            echo "We'll need to:"
            echo "  1. Create a Patreon OAuth Client"
            echo "  2. Get the Client ID and Secret"
            echo "  3. Configure the connector"
            echo ""
            echo -e "${YELLOW}Press Enter to start...${NC}"
            read
            
            clear
            echo -e "${BLUE}Step 1/3: Create Patreon OAuth Client${NC}"
            echo ""
            echo "Opening Patreon Client Registration in your browser..."
            echo "URL: https://www.patreon.com/portal/registration/register-clients"
            echo ""
            
            if command -v xdg-open > /dev/null; then
                xdg-open "$SETUP_URL" 2>/dev/null &
            elif command -v open > /dev/null; then
                open "$SETUP_URL" 2>/dev/null &
            fi
            
            echo "In Patreon Portal:"
            echo "  1. You need a creator account to register a client"
            echo "  2. Click 'Register a Client'"
            echo "  3. Fill in the form:"
            echo ""
            echo "     App Name: Open Verifiable PUT"
            echo "     App Description: OAuth client for Open Verifiable Engine"
            echo "     Redirect URIs:"
            echo -e "     ${GREEN}http://localhost:3001/callback/patreon-universal${NC}"
            echo ""
            echo "  4. Click 'Register'"
            echo ""
            echo -e "${YELLOW}Press Enter when the client is registered...${NC}"
            read
            
            clear
            echo -e "${BLUE}Step 2/3: Get Client Credentials${NC}"
            echo ""
            echo "In your Patreon Client page:"
            echo "  1. You'll see the Client ID at the top"
            echo "  2. Click 'Generate Client Secret' to create a secret"
            echo "  3. Copy both values (we'll enter them in a moment)"
            echo ""
            echo -e "${YELLOW}⚠️  Note: For full Patreon integration (campaigns, tiers, webhooks),${NC}"
            echo -e "${YELLOW}   you'll need to request additional scopes: 'pledges-to-me my-campaign'${NC}"
            echo ""
            echo -e "${YELLOW}Press Enter when you have the credentials...${NC}"
            read
            
            clear
            echo -e "${BLUE}Step 3/3: Enter Credentials${NC}"
            echo ""
            echo "Now let's configure the connector with your Patreon credentials."
            echo ""
            echo -e "${CYAN}Enter your Patreon Client ID:${NC}"
            echo -e "${YELLOW}(shown at the top of your Client page)${NC}"
            read -p "> " PATREON_CLIENT_ID
            
            if [ -z "$PATREON_CLIENT_ID" ]; then
                print_warning "Client ID cannot be empty"
                return 1
            fi
            
            echo ""
            echo -e "${CYAN}Enter your Patreon Client Secret:${NC}"
            echo -e "${YELLOW}(the secret you just generated)${NC}"
            read -s -p "> " PATREON_CLIENT_SECRET
            echo ""
            
            if [ -z "$PATREON_CLIENT_SECRET" ]; then
                print_warning "Client Secret cannot be empty"
                return 1
            fi
            
            echo ""
            print_step "Configuring Patreon connector..."
            
            if configure_connector_via_api "Patreon" "$PATREON_CLIENT_ID" "$PATREON_CLIENT_SECRET"; then
                echo ""
                print_success "Patreon sign-in is ready!"
                echo ""
                echo "Creators can now sign in with their Patreon accounts 🎉"
                echo ""
                echo -e "${CYAN}Next steps for full EPIC 2 integration:${NC}"
                echo "  • Configure Patreon webhooks for pledge events"
                echo "  • Set up campaign and tier fetching"
                echo "  • Implement vault access control"
            fi
            
            echo ""
            echo -e "${YELLOW}Press Enter to continue...${NC}"
            read
            ;;
        *)
            echo -e "${CYAN}Let's set up $PROVIDER sign-in!${NC}"
            echo ""
            echo "We'll need to:"
            echo "  1. Create an OAuth application at the provider"
            echo "  2. Get Client ID and Secret"
            echo "  3. Configure the connector"
            echo ""
            echo -e "${YELLOW}Press Enter to start...${NC}"
            read
            
            clear
            echo -e "${BLUE}Step 1/3: Create OAuth Application${NC}"
            echo ""
            echo "Opening $PROVIDER Developer Portal in your browser..."
            echo "URL: $SETUP_URL"
            echo ""
            
            if command -v xdg-open > /dev/null; then
                xdg-open "$SETUP_URL" 2>/dev/null &
            elif command -v open > /dev/null; then
                open "$SETUP_URL" 2>/dev/null &
            fi
            
            echo "In the $PROVIDER Developer Portal:"
            echo "  1. Create a new OAuth application"
            echo "  2. Application name: Open Verifiable PUT"
            echo "  3. Configure redirect URI:"
            echo ""
            echo -e "     ${GREEN}http://localhost:3001/callback/${PROVIDER,,}-universal${NC}"
            echo ""
            echo "  4. Save and copy the Client ID and Client Secret"
            echo ""
            echo -e "${YELLOW}Press Enter when you have the credentials...${NC}"
            read
            
            clear
            echo -e "${BLUE}Step 2/3: Enter Credentials${NC}"
            echo ""
            echo -e "${CYAN}Enter your $PROVIDER Client ID:${NC}"
            read -p "> " PROVIDER_CLIENT_ID
            
            if [ -z "$PROVIDER_CLIENT_ID" ]; then
                print_warning "Client ID cannot be empty"
                return 1
            fi
            
            echo ""
            echo -e "${CYAN}Enter your $PROVIDER Client Secret:${NC}"
            read -s -p "> " PROVIDER_CLIENT_SECRET
            echo ""
            
            if [ -z "$PROVIDER_CLIENT_SECRET" ]; then
                print_warning "Client Secret cannot be empty"
                return 1
            fi
            
            echo ""
            print_step "Configuring $PROVIDER connector..."
            
            if configure_connector_via_api "$PROVIDER" "$PROVIDER_CLIENT_ID" "$PROVIDER_CLIENT_SECRET"; then
                echo ""
                print_success "$PROVIDER sign-in is ready!"
                echo ""
                echo "Users can now sign in with their $PROVIDER accounts 🎉"
            fi
            
            echo ""
            echo -e "${YELLOW}Press Enter to continue...${NC}"
            read
            ;;
    esac
}

# Main menu
main() {
    print_header
    
    echo -e "${CYAN}This helper guides you through setting up social connectors.${NC}"
    echo -e "${CYAN}Each connector requires OAuth credentials from the provider.${NC}"
    echo ""
    
    while true; do
        show_connector_menu
        echo -n "Select an option (0-10): "
        read choice
        echo ""
        
        case "$choice" in
            1) interactive_setup "Google" ;;
            2) interactive_setup "GitHub" ;;
            3) interactive_setup "Facebook" ;;
            4) interactive_setup "Discord" ;;
            5) interactive_setup "Microsoft" ;;
            6) interactive_setup "Apple" ;;
            7) interactive_setup "Twitter" ;;
            8) interactive_setup "LinkedIn" ;;
            9) interactive_setup "Patreon" ;;
           10) show_current_connectors ;;
            0) 
                echo -e "${GREEN}Goodbye!${NC}"
                exit 0
                ;;
            *)
                print_warning "Invalid option. Please try again."
                echo ""
                ;;
        esac
    done
}

main

