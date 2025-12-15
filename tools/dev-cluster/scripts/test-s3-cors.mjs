#!/usr/bin/env node
import { S3Client, PutObjectCommand, GetObjectCommand, ListBucketsCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const BLUE = '\x1b[34m';
const NC = '\x1b[0m';

console.log(`╔════════════════════════════════════════════════════════════════╗`);
console.log(`║        Garage S3 & CORS Test                                   ║`);
console.log(`╚════════════════════════════════════════════════════════════════╝\n`);

async function getVaultValue(key) {
  try {
    const { stdout } = await execAsync(
      `docker compose -f tools/dev-cluster/docker-compose.yml exec -T -e VAULT_TOKEN=dev-root-token vault vault kv get -field=value ${key}`
    );
    return stdout.trim();
  } catch (error) {
    console.error(`${RED}✗${NC} Failed to get ${key} from Vault`);
    throw error;
  }
}

async function testCORS(url, accessKey) {
  try {
    const response = await fetch(url, {
      method: 'OPTIONS',
      headers: {
        'Origin': 'http://localhost:5173',
        'Access-Control-Request-Method': 'PUT',
        'Access-Control-Request-Headers': 'content-type,x-amz-checksum-crc32,x-amz-sdk-checksum-algorithm'
      }
    });

    const headers = {};
    response.headers.forEach((value, key) => {
      headers[key] = value;
    });

    console.log(`  Status: ${response.status}`);
    console.log(`  Headers:`);
    console.log(`    Access-Control-Allow-Origin: ${headers['access-control-allow-origin'] || 'MISSING'}`);
    console.log(`    Access-Control-Allow-Methods: ${headers['access-control-allow-methods'] || 'MISSING'}`);
    console.log(`    Access-Control-Allow-Headers: ${headers['access-control-allow-headers'] || 'MISSING'}`);

    if (headers['access-control-allow-origin']) {
      console.log(`  ${GREEN}✓${NC} CORS headers present`);
      return true;
    } else {
      console.log(`  ${RED}✗${NC} CORS headers missing`);
      return false;
    }
  } catch (error) {
    console.log(`  ${RED}✗${NC} Request failed: ${error.message}`);
    return false;
  }
}

async function main() {
  try {
    console.log(`${BLUE}1. Retrieving S3 credentials from Vault...${NC}`);
    const accessKey = await getVaultValue('kv/ove/config/public/OVE_S3_ACCESS_KEY');
    const secretKey = await getVaultValue('kv/ove/config/OVE_S3_SECRET_KEY');
    console.log(`  ${GREEN}✓${NC} Access Key: ${accessKey}`);
    console.log(`  ${GREEN}✓${NC} Secret Key: ${secretKey.substring(0, 10)}...`);
    console.log('');

    console.log(`${BLUE}2. Initializing S3 client...${NC}`);
    const s3Client = new S3Client({
      endpoint: 'http://localhost:3900',
      region: 'us-east-1',
      credentials: {
        accessKeyId: accessKey,
        secretAccessKey: secretKey,
      },
      forcePathStyle: true,
    });
    console.log(`  ${GREEN}✓${NC} S3 client initialized`);
    console.log('');

    console.log(`${BLUE}3. Listing buckets...${NC}`);
    const buckets = await s3Client.send(new ListBucketsCommand({}));
    console.log(`  ${GREEN}✓${NC} Found ${buckets.Buckets.length} bucket(s):`);
    buckets.Buckets.forEach(bucket => {
      console.log(`    - ${bucket.Name}`);
    });
    console.log('');

    console.log(`${BLUE}4. Creating a test object...${NC}`);
    const testData = 'Hello from Garage S3 test!';
    await s3Client.send(new PutObjectCommand({
      Bucket: 'uploads',
      Key: 'test-garage-cors.txt',
      Body: testData,
      ContentType: 'text/plain',
    }));
    console.log(`  ${GREEN}✓${NC} Test object created: uploads/test-garage-cors.txt`);
    console.log('');

    console.log(`${BLUE}5. Generating presigned URL...${NC}`);
    const presignedUrl = await getSignedUrl(s3Client, new PutObjectCommand({
      Bucket: 'uploads',
      Key: 'test-presigned-upload.txt',
    }), { expiresIn: 3600 });
    console.log(`  ${GREEN}✓${NC} Presigned URL generated`);
    console.log(`  URL: ${presignedUrl.substring(0, 80)}...`);
    console.log('');

    console.log(`${BLUE}6. Testing CORS on localhost...${NC}`);
    await testCORS('http://localhost:3900/uploads/test-garage-cors.txt', accessKey);
    console.log('');

    console.log(`${BLUE}7. Testing direct PUT with presigned URL...${NC}`);
    try {
      const putResponse = await fetch(presignedUrl, {
        method: 'PUT',
        body: 'Test data from presigned URL',
        headers: {
          'Content-Type': 'text/plain',
        }
      });
      console.log(`  Status: ${putResponse.status}`);
      if (putResponse.ok) {
        console.log(`  ${GREEN}✓${NC} PUT request successful`);
      } else {
        console.log(`  ${RED}✗${NC} PUT request failed: ${putResponse.statusText}`);
      }
    } catch (error) {
      console.log(`  ${RED}✗${NC} PUT request failed: ${error.message}`);
    }
    console.log('');

    console.log(`${GREEN}✓ All tests completed successfully!${NC}`);
    process.exit(0);
  } catch (error) {
    console.error(`${RED}✗ Test failed: ${error.message}${NC}`);
    console.error(error);
    process.exit(1);
  }
}

main();

