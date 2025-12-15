import { LogtoApiClient, waitForStudio } from './logto-api.js';
import { DockerUtils } from './docker-utils.js';
import { ApiKeyManager } from './create-api-key.js';
import type { TestIssuerDidConfig } from './types.js';

/**
 * Ensure bootstrapper application exists in Logto database
 * Replaces ensure_bootstrapper_app from logto-bootstrap-lib.sh
 */
export async function ensureBootstrapperApp(docker: DockerUtils): Promise<void> {
  console.error('Ensuring bootstrapper application exists...');
  console.error('  [DEBUG] Checking for Management API role...');

  const sql = `
DO $$
DECLARE
  role_id text;
BEGIN
  -- Get the management API role ID for default tenant
  SELECT id INTO role_id FROM roles WHERE name = 'Logto Management API access' AND tenant_id = 'default';
  
  IF role_id IS NOT NULL THEN
    -- Create bootstrapper app if it doesn't exist
    INSERT INTO applications (tenant_id, id, name, secret, type, oidc_client_metadata, custom_client_metadata, custom_data, is_third_party)
    VALUES (
      'default', 
      'bootstrapper', 
      'Bootstrapper', 
      'bootstrapper_secret', 
      'MachineToMachine', 
      jsonb_build_object(
        'redirectUris', '[]'::jsonb,
        'postLogoutRedirectUris', '[]'::jsonb
      ),
      '{}'::jsonb, 
      '{}'::jsonb, 
      false
    )
    ON CONFLICT (id) DO NOTHING;
    
    -- Assign role if not assigned
    INSERT INTO applications_roles (tenant_id, id, application_id, role_id)
    VALUES ('default', 'boot_role_rel', 'bootstrapper', role_id)
    ON CONFLICT DO NOTHING;
    
    RAISE NOTICE 'Bootstrapper app ensured';
  ELSE
    RAISE NOTICE 'Could not find Management API role';
  END IF;
END $$;
`;

  try {
    await docker.psql('logto', sql);
    console.error('  ✅ Bootstrapper app creation completed');
  } catch (error) {
    console.error('  ⚠️  Bootstrapper app creation had errors (may already exist)');
    console.error(`  [DEBUG] Error: ${error}`);
  }
}

/**
 * Bootstrap customer (wait for Studio, create API key)
 * Replaces bootstrap_customer from logto-bootstrap-lib.sh
 */
export async function bootstrapCustomer(
  adminUserId: string,
  apiKeyManager: ApiKeyManager,
  studioUrl: string = 'http://studio:3000'
): Promise<void> {
  if (!adminUserId || adminUserId === 'null') {
    console.error('  ⚠️  Admin user not created, bootstrap will be skipped');
    return;
  }

  console.error(`  ✅ Admin user created: ${adminUserId}`);
  console.error('  ℹ️  Bootstrap will be triggered via PostRegister webhook');
  console.error('  ℹ️  Waiting for Studio to be ready for API key creation...');

  // Wait for Studio to be ready
  const studioReady = await waitForStudio(studioUrl, 60);
  
  if (!studioReady) {
    console.error('  ⚠️  Studio may not be fully ready, continuing anyway...');
  }

  // Wait a bit more for bootstrap to complete
  if (studioReady) {
    console.error('  ⏳ Waiting for bootstrap to complete (webhook processing)...');
    await new Promise((resolve) => setTimeout(resolve, 15000));

    // Create API Key automatically
    try {
      const result = await apiKeyManager.createSystemAdminApiKey('admin@originvault.io');
      console.error('  ✅ System Admin API Key created and stored');
      console.error('  ℹ️  studio-node will use this key for authentication');
    } catch (error) {
      console.error('  ⚠️  API Key creation failed (non-fatal)');
      console.error(`  [DEBUG] Error: ${error}`);
      console.error('  ℹ️  Run tools/dev-cluster/scripts/fix-api-key.sh manually if needed');
    }
  }
}

/**
 * Import test issuer DID directly into Veramo database
 * Simplified version - full implementation would include mnemonic conversion
 * Replaces import_test_issuer_did_to_veramo from logto-bootstrap-lib.sh
 */
export async function importTestIssuerDidToVeramo(
  docker: DockerUtils,
  config: TestIssuerDidConfig,
  dbName: string = 'originvault'
): Promise<void> {
  console.error('  🔑 Importing Test Issuer DID into Veramo...');

  if (!config.did || (!config.privateKeyHex && !config.didKey)) {
    console.error('  ℹ️  Test issuer DID/keys not configured, skipping import');
    console.error('  💡 To enable, set in Vault:');
    console.error('     vault kv put kv/ove/config/public/TEST_ISSUER_DID value=<did>');
    console.error('     vault kv put kv/ove/config/ISSUER_DID_KEY value="<mnemonic or hex>"');
    console.error('     OR vault kv put kv/ove/config/ISSUER_PRIVATE_KEY_HEX value=<hex>');
    return;
  }

  // Check if database tables exist
  try {
    const tableCheck = await docker.psql(
      dbName,
      "SELECT 1 FROM information_schema.tables WHERE table_name = 'identifier' LIMIT 1;"
    );
    
    if (!tableCheck.trim()) {
      console.error('  ⚠️  Database tables not found (Studio migrations may not have run yet)');
      console.error('  ℹ️  Import will be retried later in reset-and-provision.sh');
      return;
    }
  } catch (error) {
    console.error('  ⚠️  Could not check for database tables');
    return;
  }

  // Check if DID already exists
  try {
    const exists = await docker.psql(
      dbName,
      `SELECT 1 FROM identifier WHERE did = '${config.did.replace(/'/g, "''")}' LIMIT 1;`
    );
    
    if (exists.trim()) {
      console.error('  ✅ DID already exists in Veramo database');
      return;
    }
  } catch (error) {
    // Continue with import
  }

  // Extract network from DID
  const provider = config.did.includes(':mainnet:')
    ? 'did:cheqd:mainnet'
    : 'did:cheqd:testnet';

  console.error(`  → Provider: ${provider}`);
  console.error(`  → DID: ${config.did}`);

  // Get system admin customer ID if available
  let customerId: string | null = null;
  try {
    const customerCheck = await docker.psql(
      dbName,
      "SELECT 1 FROM information_schema.tables WHERE table_name = 'customer' LIMIT 1;"
    );
    
    if (customerCheck.trim()) {
      const customerResult = await docker.psql(
        dbName,
        "SELECT \"customerId\" FROM customer WHERE email = 'admin@originvault.io' LIMIT 1;"
      );
      customerId = customerResult.trim() || null;
      
      if (customerId && customerId.length === 36) {
        console.error(`  → Found system admin customer: ${customerId}`);
      } else {
        customerId = null;
      }
    }
  } catch (error) {
    // Continue without customer ID
  }

  // Determine kid and controllerKeyId
  const controllerKeyId = `${config.did}#key-1`;
  const kid = config.publicKeyHex || controllerKeyId;

  // Insert into identifier table
  console.error('  → Inserting into identifier table...');
  let sqlIdentifier: string;
  
  if (customerId) {
    sqlIdentifier = `
      INSERT INTO identifier (did, provider, alias, "saveDate", "updateDate", "controllerKeyId", "customerId") 
      VALUES ('${config.did.replace(/'/g, "''")}', '${provider}', 'test-issuer-auto', NOW(), NOW(), '${controllerKeyId}', '${customerId}') 
      ON CONFLICT (did) DO UPDATE SET "customerId" = EXCLUDED."customerId";
    `;
  } else {
    sqlIdentifier = `
      INSERT INTO identifier (did, provider, alias, "saveDate", "updateDate", "controllerKeyId") 
      VALUES ('${config.did.replace(/'/g, "''")}', '${provider}', 'test-issuer-auto', NOW(), NOW(), '${controllerKeyId}') 
      ON CONFLICT (did) DO NOTHING;
    `;
  }

  try {
    await docker.psql(dbName, sqlIdentifier);
    console.error('  ✅ Inserted into identifier table');
  } catch (error) {
    console.error(`  ❌ Failed to insert into identifier table: ${error}`);
    throw error;
  }

  // Insert into key table
  console.error('  → Inserting into key table...');
  
  // Use provided public key or derive if needed
  // Note: Full implementation would derive from private key using @noble/curves
  const publicKeyHex = config.publicKeyHex || '';
  
  if (!publicKeyHex && config.privateKeyHex) {
    console.error('  ⚠️  Public key not provided and derivation not implemented');
    console.error('  💡 Veramo may derive public key from private key');
  }

  let sqlKey: string;
  
  if (customerId) {
    sqlKey = `
      INSERT INTO key (kid, kms, type, "publicKeyHex", meta, "identifierDid", "privateKeyHex", "customerId") 
      VALUES ('${kid.replace(/'/g, "''")}', 'postgres', 'Ed25519', '${publicKeyHex.replace(/'/g, "''")}', NULL, '${config.did.replace(/'/g, "''")}', '${(config.privateKeyHex || '').replace(/'/g, "''")}', '${customerId}') 
      ON CONFLICT (kid) DO UPDATE SET "customerId" = EXCLUDED."customerId", "privateKeyHex" = EXCLUDED."privateKeyHex", "publicKeyHex" = EXCLUDED."publicKeyHex";
    `;
  } else {
    sqlKey = `
      INSERT INTO key (kid, kms, type, "publicKeyHex", meta, "identifierDid", "privateKeyHex") 
      VALUES ('${kid.replace(/'/g, "''")}', 'postgres', 'Ed25519', '${publicKeyHex.replace(/'/g, "''")}', NULL, '${config.did.replace(/'/g, "''")}', '${(config.privateKeyHex || '').replace(/'/g, "''")}') 
      ON CONFLICT (kid) DO UPDATE SET "privateKeyHex" = EXCLUDED."privateKeyHex", "publicKeyHex" = EXCLUDED."publicKeyHex";
    `;
  }

  try {
    await docker.psql(dbName, sqlKey);
    console.error('  ✅ Inserted into key table');
  } catch (error) {
    console.error(`  ❌ Failed to insert into key table: ${error}`);
    throw error;
  }

  // Verify the import succeeded
  try {
    const verifyExists = await docker.psql(
      dbName,
      `SELECT 1 FROM identifier WHERE did = '${config.did.replace(/'/g, "''")}' LIMIT 1;`
    );
    
    if (verifyExists.trim()) {
      console.error('  ✅ Test issuer DID imported into Veramo database');
      console.error(`  ℹ️  Studio can now use this DID: ${config.did}`);
    } else {
      throw new Error('DID import appeared to succeed but verification failed');
    }
  } catch (error) {
    console.error(`  ❌ Verification failed: ${error}`);
    throw error;
  }
}







