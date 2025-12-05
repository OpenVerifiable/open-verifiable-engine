# Adobe Creative Cloud Assets Webhook Configuration

This document describes how to configure event registration for Adobe Creative Cloud Assets webhooks.

## Overview

The webhook handler receives events from Adobe Creative Cloud Assets API when files or directories are created, updated, or deleted. This enables real-time synchronization of Creative Cloud Assets with the Open Verifiable Engine.

## Supported Events

- **Directory Created** (`directory.created`)
- **Directory Deleted** (`directory.deleted`)
- **Directory Updated** (`directory.updated`)
- **File Created** (`file.created`)
- **File Deleted** (`file.deleted`)
- **File Updated** (`file.updated`)

## Configuration Steps

### 1. OAuth 2.0 Setup

The OAuth 2.0 callback URL is configured as:
```
https://open-verifiable-auth.ngrok.app/callback
```

Ensure this URL is registered in your Adobe Developer Console application settings.

### 2. Environment Variables

Add the following to your `.env` file:

```bash
# Adobe OAuth Credentials (used for webhook authentication)
ADOBE_CLIENT_ID=your_adobe_client_id
ADOBE_CLIENT_SECRET=your_adobe_client_secret
```

These are the same OAuth 2.0 credentials used for the Adobe connector. The client secret is used to verify the authenticity of incoming webhook requests. Get these from your Adobe Developer Console application settings.

### 3. Webhook Registration

Register the webhook in Adobe Developer Console:

1. Navigate to your Adobe application in the Developer Console
2. Go to the "Webhooks" or "Event Registration" section
3. Create a new webhook with the following settings:

   **Webhook URL:**
   ```
   https://open-verifiable-auth.ngrok.app/api/adobe/cc-assets/webhook
   ```
   
   **Delivery Style:**
   - **Single**: Each event triggers a separate HTTP request
   - **Batch**: Multiple events are grouped into a single HTTP request
   
   **Events to Subscribe:**
   - Directory Created
   - Directory Deleted
   - Directory Updated
   - File Created
   - File Deleted
   - File Updated

### 4. Webhook Endpoint

The webhook endpoint is available at:
```
POST /api/adobe/cc-assets/webhook
```

### 5. Authentication

The webhook handler supports two authentication methods:

1. **Basic Authentication**: Uses OAuth client ID and client secret
   - Header: `Authorization: Basic <base64(clientId:clientSecret)>`
   
2. **Signature Verification**: Uses HMAC-SHA256 with the client secret
   - Signature header: `X-Adobe-Signature`, `X-Signature`, or `X-Webhook-Signature`
   - The signature is computed using the OAuth client secret

If `ADOBE_CLIENT_ID` or `ADOBE_CLIENT_SECRET` is not set, webhook authentication will be disabled (not recommended for production).

## Webhook Payload Format

### Single Delivery Style

```json
{
  "event": "file.created",
  "timestamp": "2025-01-15T10:30:00Z",
  "data": {
    "id": "file_123",
    "type": "file",
    "path": "/Projects/MyProject/image.jpg",
    "name": "image.jpg",
    "parentId": "dir_456",
    "size": 1024000,
    "mimeType": "image/jpeg",
    "createdAt": "2025-01-15T10:30:00Z",
    "modifiedAt": "2025-01-15T10:30:00Z"
  }
}
```

### Batch Delivery Style

```json
{
  "events": [
    {
      "event": "file.created",
      "timestamp": "2025-01-15T10:30:00Z",
      "data": {
        "id": "file_123",
        "type": "file",
        "path": "/Projects/MyProject/image.jpg",
        "name": "image.jpg"
      }
    },
    {
      "event": "directory.created",
      "timestamp": "2025-01-15T10:31:00Z",
      "data": {
        "id": "dir_789",
        "type": "directory",
        "path": "/Projects/NewFolder",
        "name": "NewFolder"
      }
    }
  ],
  "timestamp": "2025-01-15T10:31:00Z",
  "webhookId": "webhook_abc123"
}
```

## Response Format

The webhook endpoint always returns a 200 status code to acknowledge receipt:

```json
{
  "received": true
}
```

If there's a processing error, the response will still be 200, but will include an error message:

```json
{
  "received": true,
  "error": "Processing error logged"
}
```

## Implementation Status

Currently, the webhook handlers are stubbed with TODO comments. To implement the actual logic:

1. **Directory Events**: Update `handleDirectoryCreated`, `handleDirectoryDeleted`, and `handleDirectoryUpdated` functions
2. **File Events**: Update `handleFileCreated`, `handleFileDeleted`, and `handleFileUpdated` functions

Each handler should:
- Store/update metadata in the database
- Trigger C2PA analysis for files if applicable
- Update file/directory indexes
- Generate trust credentials if needed
- Notify relevant services

## Testing

To test the webhook locally:

1. Use a tool like [ngrok](https://ngrok.com/) to expose your local server
2. Update the webhook URL in Adobe Developer Console to point to your ngrok URL
3. Make changes to files/directories in Creative Cloud Assets
4. Check server logs for incoming webhook events

## Troubleshooting

### Webhook not receiving events

- Verify the webhook URL is publicly accessible
- Check that the URL is correctly registered in Adobe Developer Console
- Ensure the endpoint returns 200 status codes
- Check server logs for incoming requests

### Authentication failing

- Verify `ADOBE_CLIENT_ID` and `ADOBE_CLIENT_SECRET` match your Adobe Developer Console application credentials
- Check that Adobe is sending either Basic Auth or signature headers
- Review the authentication methods in the webhook handler if Adobe uses a different authentication scheme
- Ensure the client secret matches the one configured in your Adobe application

### Events not processing

- Check server logs for error messages
- Verify the event payload structure matches the expected format
- Ensure event handlers are properly implemented (currently stubbed)

