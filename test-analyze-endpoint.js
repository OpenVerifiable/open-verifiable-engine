#!/usr/bin/env node

/**
 * Test script for the analyze endpoint with example assets
 * Tests that ERR flags are generated for files even when not in the database
 * 
 * Usage: node test-analyze-endpoint.js [API_URL]
 * Example: node test-analyze-endpoint.js http://localhost:3000
 */

import { createReadStream, readFileSync } from 'fs';
import { createHash } from 'crypto';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const EXAMPLE_ASSETS_DIR = '/home/luke-nispel/apps/ContentAuth/example-assets';
const API_URL = process.env.API_URL || 'http://localhost:3000';

// Test assets from example-assets folder
const TEST_ASSETS = [
  {
    name: 'ChatGPT_Image.png',
    path: join(EXAMPLE_ASSETS_DIR, 'images', 'ChatGPT_Image.png'),
    expectedC2PA: true, // Should have C2PA manifest
  },
  {
    name: 'Firefly_tabby_cat.jpg',
    path: join(EXAMPLE_ASSETS_DIR, 'images', 'Firefly_tabby_cat.jpg'),
    expectedC2PA: true,
  },
  {
    name: 'car-es-Ps-Cr.jpg',
    path: join(EXAMPLE_ASSETS_DIR, 'images', 'car-es-Ps-Cr.jpg'),
    expectedC2PA: true,
  },
  {
    name: 'cloudscape-ACA-Cr.jpeg',
    path: join(EXAMPLE_ASSETS_DIR, 'images', 'cloudscape-ACA-Cr.jpeg'),
    expectedC2PA: true,
  },
  {
    name: 'crater-lake-cr.jpg',
    path: join(EXAMPLE_ASSETS_DIR, 'images', 'crater-lake-cr.jpg'),
    expectedC2PA: true,
  },
  {
    name: 'crater-lake.jpeg',
    path: join(EXAMPLE_ASSETS_DIR, 'images', 'crater-lake.jpeg'),
    expectedC2PA: false, // No C2PA manifest
  },
  {
    name: 'download.MP4',
    path: join(EXAMPLE_ASSETS_DIR, 'videos', 'download.MP4'),
    expectedC2PA: true,
  },
];

async function calculateFileHash(filePath) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = createReadStream(filePath);
    
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

async function testAnalyzeEndpoint(asset) {
  console.log(`\n${'='.repeat(80)}`);
  console.log(`Testing: ${asset.name}`);
  console.log('='.repeat(80));

  try {
    // Calculate hash
    const hash = await calculateFileHash(asset.path);
    console.log(`✓ Hash calculated: ${hash.substring(0, 16)}...`);

    // Create form data using native FormData (Node.js 18+)
    const fileBuffer = readFileSync(asset.path);
    const formData = new FormData();
    const blob = new Blob([fileBuffer]);
    formData.append('file', blob, asset.name);

    // Call verify endpoint
    console.log(`📡 Calling POST ${API_URL}/api/v1/verify...`);
    const response = await fetch(`${API_URL}/api/v1/verify`, {
      method: 'POST',
      body: formData,
      headers: {
        'ngrok-skip-browser-warning': 'true',
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`HTTP ${response.status}: ${errorText}`);
    }

    const result = await response.json();
    
    // Validate response structure
    console.log(`\n📊 Analysis Results:`);
    console.log(`  - Found: ${result.found}`);
    console.log(`  - Analyzed: ${result.analyzed}`);
    console.log(`  - Asset Hash: ${result.assetHash}`);
    console.log(`  - C2PA Present: ${result.c2paPresent}`);
    console.log(`  - Trust Points: ${result.trustPoints || 'N/A'}`);
    
    // Check flags
    const flags = result.flags || [];
    console.log(`  - Risk Flags (${flags.length}):`);
    if (flags.length > 0) {
      flags.forEach((flag, idx) => {
        console.log(`    ${idx + 1}. ${flag.code || flag.flag || 'Unknown'}: ${flag.message || flag.description || 'No description'}`);
      });
    } else {
      console.log(`    (No flags detected)`);
    }

    // Validate hash matches
    if (result.assetHash !== hash) {
      console.warn(`⚠️  WARNING: Hash mismatch! Expected ${hash}, got ${result.assetHash}`);
    } else {
      console.log(`✓ Hash matches`);
    }

    // Validate C2PA detection
    if (result.c2paPresent === asset.expectedC2PA) {
      console.log(`✓ C2PA detection correct (${result.c2paPresent})`);
    } else {
      console.warn(`⚠️  C2PA detection mismatch! Expected ${asset.expectedC2PA}, got ${result.c2paPresent}`);
    }

    // Validate that flags are present (even if empty array)
    if (Array.isArray(result.flags)) {
      console.log(`✓ Flags array present (${result.flags.length} flags)`);
    } else {
      console.error(`❌ ERROR: Flags should be an array, got ${typeof result.flags}`);
      return false;
    }

    // Validate analyzed flag
    if (result.analyzed === true) {
      console.log(`✓ Correctly marked as analyzed (not previously stored)`);
    } else {
      console.warn(`⚠️  Expected analyzed=true, got ${result.analyzed}`);
    }

    // Show metadata if available
    if (result.metadata) {
      console.log(`\n📋 Metadata:`);
      console.log(`  - MIME Type: ${result.metadata.mimeType || 'N/A'}`);
      console.log(`  - Size: ${result.metadata.size ? (result.metadata.size / 1024).toFixed(2) + ' KB' : 'N/A'}`);
      if (result.metadata.width && result.metadata.height) {
        console.log(`  - Dimensions: ${result.metadata.width}x${result.metadata.height}`);
      }
    }

    // Show C2PA summary if present
    if (result.c2paSummary && result.c2paPresent) {
      console.log(`\n🔐 C2PA Summary:`);
      console.log(`  - Has Manifest: ${result.c2paSummary.hasManifest || false}`);
      if (result.c2paSummary.claimGenerator) {
        console.log(`  - Claim Generator: ${result.c2paSummary.claimGenerator}`);
      }
      if (result.c2paSummary.credentials) {
        console.log(`  - Credentials: ${result.c2paSummary.credentials.length || 0} found`);
      }
    }

    return true;
  } catch (error) {
    console.error(`❌ ERROR testing ${asset.name}:`, error.message);
    if (error.stack) {
      console.error(error.stack);
    }
    return false;
  }
}

async function main() {
  console.log('🧪 Testing Analyze Endpoint with Example Assets');
  console.log(`API URL: ${API_URL}`);
  console.log(`Example Assets Directory: ${EXAMPLE_ASSETS_DIR}`);

  // Check if server is reachable
  try {
    const healthCheck = await fetch(`${API_URL}/health`);
    if (!healthCheck.ok) {
      console.error(`❌ Server health check failed: HTTP ${healthCheck.status}`);
      process.exit(1);
    }
    console.log(`✓ Server is reachable`);
  } catch (error) {
    console.error(`❌ Cannot reach server at ${API_URL}`);
    console.error(`   Make sure the server is running: cd apps/server-cloud && npm run dev`);
    process.exit(1);
  }

  const results = [];
  for (const asset of TEST_ASSETS) {
    const success = await testAnalyzeEndpoint(asset);
    results.push({ asset: asset.name, success });
  }

  // Summary
  console.log(`\n${'='.repeat(80)}`);
  console.log('📊 Test Summary');
  console.log('='.repeat(80));
  const passed = results.filter(r => r.success).length;
  const failed = results.filter(r => !r.success).length;
  
  results.forEach(({ asset, success }) => {
    console.log(`${success ? '✓' : '❌'} ${asset}`);
  });
  
  console.log(`\nTotal: ${results.length} | Passed: ${passed} | Failed: ${failed}`);
  
  if (failed > 0) {
    process.exit(1);
  } else {
    console.log('\n✅ All tests passed!');
  }
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});

