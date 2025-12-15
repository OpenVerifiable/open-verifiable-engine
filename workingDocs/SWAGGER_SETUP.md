# Swagger API Documentation Setup

## Public Swagger Documentation

The Open Verifiable Engine API includes comprehensive Swagger/OpenAPI documentation that can be publicly exposed via ngrok.

## Quick Setup

### 1. Configure Static Ngrok Domain (Recommended)

To use a custom domain like `open-verifiable-swagger.ngrok.app`:

1. **Get a static domain from ngrok** (requires paid plan):
   - Go to https://dashboard.ngrok.com/domains
   - Reserve a domain: `open-verifiable-swagger.ngrok.app`

2. **Update your `.env` file**:
   ```bash
   NGROK_AUTHTOKEN=your_ngrok_token
   NGROK_DOMAIN=open-verifiable-swagger.ngrok.app
   SWAGGER_PUBLIC_URL=https://open-verifiable-swagger.ngrok.app
   ```

3. **Restart the server**:
   ```bash
   pnpm start
   ```

### 2. Access Swagger Documentation

Once configured, access the Swagger UI at:
- **Public URL**: `https://open-verifiable-swagger.ngrok.app/docs`
- **API Spec (JSON)**: `https://open-verifiable-swagger.ngrok.app/api/v1/api/spec`
- **API Spec (YAML)**: `https://open-verifiable-swagger.ngrok.app/api/v1/api/spec.yaml`

### 3. Using Free Ngrok (Random Domain)

If you don't have a paid ngrok plan:

1. **Set your ngrok token**:
   ```bash
   NGROK_AUTHTOKEN=your_ngrok_token
   ```

2. **Start the server** - it will automatically create a tunnel:
   ```bash
   pnpm start
   ```

3. **Find your Swagger URL** in the server logs:
   ```
   ✅ ngrok tunnels established:
      Backend API:  https://xxxx-xxxx-xxxx.ngrok-free.dev
      Swagger Docs: https://xxxx-xxxx-xxxx.ngrok-free.dev/docs
   ```

4. **Access the docs** at the URL shown in logs

## API Documentation Features

The Swagger documentation includes:

- **Interactive API Explorer**: Try out endpoints directly from the browser
- **Complete Endpoint Documentation**: All routes with request/response schemas
- **Authentication Methods**: VP-based API keys, Studio API keys, JWT
- **Request/Response Examples**: Sample payloads for all endpoints
- **OpenAPI 3.0 Spec**: Downloadable JSON and YAML specifications

## API Endpoints Documented

- **Ingestion**: Asset upload and C2PA manifest generation
- **Verification**: Asset integrity verification and metadata retrieval
- **Registries**: Trust registry and schema management
- **API Metadata**: API identity and OpenAPI specification
- **Credentials**: Credential offers and verifiable credentials
- **Signing**: C2PA signing and manifest operations
- **Connect**: Aries connection invitations
- **DIDComm**: Secure messaging endpoints
- **API Keys**: API key management
- **Tenants**: Multi-tenant organization management
- **Trust Frameworks**: Trust framework configuration
- **Branding**: Customization endpoints
- **Schemas**: Credential schema management

## Notes

- **Free ngrok accounts** show a browser warning page. Users need to click through or add the header `'ngrok-skip-browser-warning': 'true'`
- **CORS** is configured to allow all ngrok domains
- The Swagger UI automatically detects the current server URL
- All endpoints are documented with examples and schemas

## Troubleshooting

### Swagger UI not loading
- Check that ngrok tunnel is running: Look for "✅ ngrok tunnels established" in logs
- Verify CORS is allowing your domain
- Check browser console for errors

### Domain not working
- Ensure `NGROK_DOMAIN` matches your reserved domain exactly
- Verify your ngrok account has access to static domains (paid plan required)
- Check ngrok dashboard for domain status

### API calls failing
- Ensure you're using the correct base URL from Swagger
- Check authentication requirements for protected endpoints
- Verify the ngrok tunnel is active and not expired








