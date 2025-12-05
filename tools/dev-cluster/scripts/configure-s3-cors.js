#!/usr/bin/env node
/**
 * Configure CORS for SeaweedFS S3 uploads bucket
 * This script sets CORS rules to allow cross-origin uploads from the frontend
 * 
 * Supports both Vault-based and environment variable credential sources
 */

const { S3Client, PutBucketCorsCommand } = require('@aws-sdk/client-s3');
const { execSync } = require('child_process');

// Get credentials from Vault or environment variables
const VAULT_ADDR = process.env.VAULT_ADDR || 'http://vault:8200';
const VAULT_TOKEN = process.env.VAULT_TOKEN || 'dev-root-token';

let accessKey, secretKey;

// Try environment variables first (for simpler setups)
if (process.env.OVE_S3_ACCESS_KEY && process.env.OVE_S3_SECRET_KEY) {
  console.log('🔐 Using S3 credentials from environment variables...');
  accessKey = process.env.OVE_S3_ACCESS_KEY;
  secretKey = process.env.OVE_S3_SECRET_KEY;
} else {
  // Fall back to Vault
  console.log('🔐 Fetching S3 credentials from Vault...');
  try {
    accessKey = execSync(`vault kv get -field=value -address=${VAULT_ADDR} -token=${VAULT_TOKEN} kv/ove/config/public/OVE_S3_ACCESS_KEY`, { encoding: 'utf-8' }).trim();
    secretKey = execSync(`vault kv get -field=value -address=${VAULT_ADDR} -token=${VAULT_TOKEN} kv/ove/config/OVE_S3_SECRET_KEY`, { encoding: 'utf-8' }).trim();
  } catch (error) {
    console.error('❌ Failed to fetch credentials from Vault:', error.message);
    console.error('   Set OVE_S3_ACCESS_KEY and OVE_S3_SECRET_KEY environment variables as an alternative');
    process.exit(1);
  }
}

const endpoint = process.env.OVE_S3_ENDPOINT || 'http://s3:8333';
const bucket = process.env.OVE_S3_BUCKET || 'uploads';

console.log(`🔧 Configuring CORS for bucket: ${bucket}...`);

const s3Client = new S3Client({
  endpoint,
  region: 'us-east-1',
  credentials: {
    accessKeyId: accessKey,
    secretAccessKey: secretKey,
  },
  forcePathStyle: true,
});

const corsConfig = {
  Bucket: bucket,
  CORSConfiguration: {
    CORSRules: [
      {
        AllowedOrigins: ['*'],
        AllowedMethods: ['GET', 'PUT', 'POST', 'DELETE', 'HEAD', 'OPTIONS'],
        AllowedHeaders: ['*'],
        ExposeHeaders: ['ETag', 'x-amz-server-side-encryption', 'x-amz-request-id', 'x-amz-id-2'],
        MaxAgeSeconds: 3600,
      },
    ],
  },
};

(async () => {
  try {
    // Wait for S3 service to be ready
    let retries = 5;
    while (retries > 0) {
      try {
        await s3Client.send(new PutBucketCorsCommand(corsConfig));
        console.log('✅ CORS configured for uploads bucket');
        process.exit(0);
      } catch (error) {
        if (error.name === 'NetworkingError' || error.code === 'ECONNREFUSED') {
          retries--;
          if (retries > 0) {
            console.log(`  Waiting for S3 service... (${5 - retries}/5)`);
            await new Promise(resolve => setTimeout(resolve, 2000));
          } else {
            throw error;
          }
        } else {
          throw error;
        }
      }
    }
  } catch (error) {
    console.error('❌ Failed to configure CORS:', error.message);
    console.error('   Error details:', error);
    console.error('   This is not critical - CORS may already be configured via -allowedOrigins flag');
    console.error('   Or CORS can be configured manually via S3 API');
    process.exit(0); // Don't fail the container startup
  }
})();

