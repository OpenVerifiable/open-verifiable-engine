#!/usr/bin/env tsx
/**
 * Generate a Development Credential Definition ID (Placeholder)
 * 
 * For development, this generates a placeholder credential definition ID.
 * For production, you'll need to register on a ledger like Cheqd.
 * 
 * Usage:
 *   cd packages/ove-vc
 *   tsx scripts/generate-cred-def-dev.ts
 */

import { randomBytes } from 'crypto';

function generateDevCredentialDefinitionId() {
  // Generate a mock credential definition ID for development
  // Format: cred:def:dev:<random-hex>
  const randomId = randomBytes(16).toString('hex');
  const credentialDefinitionId = `cred:def:dev:${randomId}`;
  
  console.log('='.repeat(80));
  console.log('🔧 Development Credential Definition ID Generator');
  console.log('='.repeat(80));
  console.log('\n📝 Generated development credential definition ID:');
  console.log(`   ${credentialDefinitionId}\n`);
  console.log('='.repeat(80));
  console.log('✅ Add this to your .env file:');
  console.log('='.repeat(80));
  console.log(`API_KEY_CRED_DEF_ID=${credentialDefinitionId}`);
  console.log('='.repeat(80));
  console.log('\n📝 Also ensure you have set:');
  console.log('   OVE_KMS_SECRET_KEY or ENCRYPTION_KEY (for KMS)');
  console.log('\n⚠️  Note: This is a DEVELOPMENT placeholder ID.');
  console.log('   For production, you need to:');
  console.log('   1. Register the schema on a ledger (e.g., Cheqd)');
  console.log('   2. Create a credential definition from that schema');
  console.log('   3. Use the real credential definition ID from the ledger');
  console.log('\n💡 To generate a real credential definition ID, you need to:');
  console.log('   - Install native dependencies (node-gyp, build tools)');
  console.log('   - Run: pnpm generate-cred-def (requires full Credo setup)');
  console.log('   - Or register manually on Cheqd/Indy ledger\n');
  
  return credentialDefinitionId;
}

// Run the script
const credDefId = generateDevCredentialDefinitionId();
process.exit(0);

