#!/usr/bin/env node
/**
 * Verifies that a DID imported into the Veramo database can be retrieved
 * This test catches the "credential.issuer must be a DID managed by this agent" error
 * 
 * Requirements:
 * - Node.js with @veramo packages installed
 * - Run from a directory with node_modules (e.g., studio or open-verifiable-engine root)
 * 
 * Usage:
 *   cd /path/to/project/with/node_modules
 *   node tools/dev-cluster/scripts/tests/verify-did-in-veramo.js <did>
 */

let DataSource, createAgent, DIDManager, KeyManager, DIDStore, KeyStore, PrivateKeyStore, KeyManagementSystem;

try {
  DataSource = require('typeorm').DataSource;
  createAgent = require('@veramo/core').createAgent;
  DIDManager = require('@veramo/did-manager').DIDManager;
  KeyManager = require('@veramo/key-manager').KeyManager;
  const dataStore = require('@veramo/data-store');
  DIDStore = dataStore.DIDStore;
  KeyStore = dataStore.KeyStore;
  PrivateKeyStore = dataStore.PrivateKeyStore;
  KeyManagementSystem = require('@veramo/key-manager').KeyManagementSystem;
} catch (error) {
  console.error('❌ Error: Required packages not found');
  console.error('   Missing:', error.message);
  console.error('\n💡 To fix:');
  console.error('   1. Run from open-verifiable-engine root:');
  console.error('      cd /path/to/open-verifiable-engine');
  console.error('      node tools/dev-cluster/scripts/tests/verify-did-in-veramo.js <did>');
  console.error('   2. Or run from a package with dependencies (e.g., packages/ove-vc):');
  console.error('      cd packages/ove-vc');
  console.error('      node ../../tools/dev-cluster/scripts/tests/verify-did-in-veramo.js <did>');
  console.error('   3. Or install dependencies in test directory:');
  console.error('      cd tools/dev-cluster/scripts/tests');
  console.error('      npm install typeorm @veramo/core @veramo/did-manager @veramo/key-manager @veramo/data-store');
  console.error('\n💡 Alternative: Use the bash tests instead (no dependencies needed):');
  console.error('   cd tools/dev-cluster/scripts/tests');
  console.error('   ./test-did-import-veramo.sh');
  process.exit(1);
}

// Try to import entities (may not be available in all environments)
let Identifier, Key;
try {
  const entities = require('@veramo/data-store');
  Identifier = entities.Identifier;
  Key = entities.Key;
} catch (e) {
  // Entities may not be exported, we'll use raw SQL queries instead
}

// Database configuration
const DB_URL = process.env.DB_URL || 'postgres://postgres:password@localhost:5432/originvault';
const TEST_DID = process.env.TEST_DID || process.argv[2];

if (!TEST_DID) {
  console.error('❌ Error: TEST_DID not provided');
  console.error('   Usage: node verify-did-in-veramo.js <did>');
  console.error('   Or set TEST_DID environment variable');
  process.exit(1);
}

async function verifyDIDInVeramo() {
  console.log(`🔍 Verifying DID in Veramo: ${TEST_DID}\n`);

  try {
    // Create database connection
    const dbConnection = new DataSource({
      type: 'postgres',
      url: DB_URL,
      synchronize: false,
      logging: false,
    });

    await dbConnection.initialize();
    console.log('✅ Database connection established');

    // Check if DID exists in database using raw query
    const identifierResult = await dbConnection.query(
      'SELECT * FROM identifier WHERE did = $1',
      [TEST_DID]
    );

    if (!identifierResult || identifierResult.length === 0) {
      console.error(`❌ DID not found in database: ${TEST_DID}`);
      console.error('   Run import script first: ./scripts/import-did-to-veramo.sh');
      await dbConnection.destroy();
      process.exit(1);
    }

    const identifier = identifierResult[0];
    console.log('✅ DID found in database');
    console.log(`   Provider: ${identifier.provider}`);
    console.log(`   Controller Key ID: ${identifier.controllerKeyId || 'not set'}`);

    // Check if key exists
    const keyResult = await dbConnection.query(
      'SELECT * FROM key WHERE "identifierDid" = $1',
      [TEST_DID]
    );

    if (!keyResult || keyResult.length === 0) {
      console.error(`❌ Key not found for DID: ${TEST_DID}`);
      await dbConnection.destroy();
      process.exit(1);
    }

    const key = keyResult[0];
    console.log('✅ Key found in database');
    console.log(`   KID: ${key.kid}`);
    console.log(`   Type: ${key.type}`);
    console.log(`   KMS: ${key.kms}`);
    console.log(`   Has Private Key: ${key.privateKeyHex ? 'yes' : 'no'}`);
    console.log(`   Has Public Key: ${key.publicKeyHex ? 'yes' : 'no'}`);

    // Create Veramo agent with same database connection
    const privateKeyStore = new PrivateKeyStore(dbConnection);
    const kms = new KeyManagementSystem(privateKeyStore);

    const agent = createAgent({
      plugins: [
        new DIDManager({
          store: new DIDStore(dbConnection),
          defaultProvider: identifier.provider || 'did:cheqd:testnet',
          providers: {},
        }),
        new KeyManager({
          store: new KeyStore(dbConnection),
          kms: {
            postgres: kms,
          },
        }),
      ],
    });

    console.log('\n🔍 Attempting to retrieve DID via Veramo agent...');

    // This is the critical test - if this fails, we get the error:
    // "credential.issuer must be a DID managed by this agent"
    try {
      const retrievedIdentifier = await agent.didManagerGet({ did: TEST_DID });

      if (retrievedIdentifier) {
        console.log('✅ SUCCESS: DID retrieved via Veramo agent');
        console.log(`   DID: ${retrievedIdentifier.did}`);
        console.log(`   Provider: ${retrievedIdentifier.provider}`);
        console.log(`   Keys: ${retrievedIdentifier.keys.length}`);
        console.log(`   Services: ${retrievedIdentifier.services.length}`);

        // Verify we can use it for credential signing
        if (retrievedIdentifier.keys.length > 0) {
          console.log('\n✅ DID is ready for credential signing');
          console.log('   The DID can be used as a credential issuer');
        } else {
          console.warn('\n⚠️  WARNING: DID has no keys');
          console.warn('   Credential signing may fail');
        }

        await dbConnection.destroy();
        process.exit(0);
      } else {
        console.error('❌ FAILED: didManagerGet returned null');
        await dbConnection.destroy();
        process.exit(1);
      }
    } catch (error) {
      console.error('❌ FAILED: Error retrieving DID via Veramo agent');
      console.error(`   Error: ${error.message}`);
      console.error('\n💡 This is the error that causes:');
      console.error('   "credential.issuer must be a DID managed by this agent"');
      console.error('\n💡 Possible causes:');
      console.error('   1. Key relationship mismatch (kid or controllerKeyId)');
      console.error('   2. Missing or incorrect private key');
      console.error('   3. Provider mismatch');
      console.error('   4. Database connection mismatch');
      console.error('\n💡 Check the database:');
      console.error(`   SELECT * FROM identifier WHERE did = '${TEST_DID}';`);
      console.error(`   SELECT * FROM key WHERE "identifierDid" = '${TEST_DID}';`);

      await dbConnection.destroy();
      process.exit(1);
    }
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

verifyDIDInVeramo();

