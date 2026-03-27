/**
 * Key Rotation Module
 * Implements C2PA Level 1 requirement O.2 - Key rotation capability
 * 
 * Supports zero-downtime rotation with HashiCorp Vault and
 * file-based rotation with encrypted keys.
 */

import { writeFile, readFile, mkdir, unlink } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import { encryptKey, saveEncryptedKey } from './key-storage.js';
import type { VaultConfigManager } from '@ove/hashicorp-vault';
import { requestCertificateForRotation } from './ssl-cert-request.js';

/** Logical Vault config keys — must match `C2paSigner` and `storeInVault` in provision-test-cert. */
export function vaultPrivateKeyName(keyId: string): string {
  return `C2PA_PRIVATE_KEY_${keyId}`;
}

export function vaultCertificateName(keyId: string): string {
  return `C2PA_CERTIFICATE_${keyId}`;
}

export interface KeyRotationOptions {
  /** Current key ID (for Vault) */
  currentKeyId?: string;
  /** New key ID (for Vault) */
  newKeyId?: string;
  /** Vault manager instance */
  vaultManager?: VaultConfigManager;
  /** Password for encrypted keys */
  password?: string;
  /** Path to save backup */
  backupPath?: string;
  /** SSL.com API key for certificate provisioning */
  sslComApiKey?: string;
  /** Certificate DN fields */
  distinguishedName?: {
    cn: string;
    o: string;
    c: string;
  };
}

export interface KeyRotationResult {
  success: boolean;
  oldKeyId?: string;
  newKeyId?: string;
  backupPath?: string;
  certificate?: string;
  error?: string;
}

/** Result of {@link checkRotationNeeded} / {@link checkRotationNeededFromPem} / {@link checkRotationNeededFromVault} */
export interface RotationCheckResult {
  needed: boolean;
  daysRemaining: number;
  reason: string;
}

/**
 * Generates a new EC P-256 key pair
 */
async function generateKeyPair(): Promise<{ privateKey: string; publicKey: string }> {
  const { generateKeyPairSync } = await import('crypto');
  
  const { privateKey, publicKey } = generateKeyPairSync('ec', {
    namedCurve: 'P-256',
    publicKeyEncoding: {
      type: 'spki',
      format: 'pem'
    },
    privateKeyEncoding: {
      type: 'pkcs8',
      format: 'pem'
    }
  });
  
  return { privateKey, publicKey };
}

/**
 * Generates a Certificate Signing Request (CSR)
 */
async function generateCSR(
  privateKey: string,
  dn: { cn: string; o: string; c: string }
): Promise<string> {
  const { spawn } = await import('child_process');
  const { writeFile: writeTempFile, unlink } = await import('fs/promises');
  const { join } = await import('path');
  const { tmpdir } = await import('os');
  
  const tempKeyPath = join(tmpdir(), `temp-key-${Date.now()}.pem`);
  const tempCsrPath = join(tmpdir(), `temp-csr-${Date.now()}.pem`);
  
  try {
    // Write private key to temp file
    await writeTempFile(tempKeyPath, privateKey);
    
    // Generate CSR using openssl
    await new Promise<void>((resolve, reject) => {
      const proc = spawn('openssl', [
        'req', '-new',
        '-key', tempKeyPath,
        '-out', tempCsrPath,
        '-subj', `/C=${dn.c}/O=${dn.o}/CN=${dn.cn}`
      ]);
      
      proc.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`CSR generation failed with code ${code}`));
      });
      
      proc.on('error', reject);
    });
    
    // Read CSR
    const csr = await readFile(tempCsrPath, 'utf-8');
    
    // Clean up
    await unlink(tempKeyPath);
    await unlink(tempCsrPath);
    
    return csr;
  } catch (error) {
    // Clean up on error
    try {
      if (existsSync(tempKeyPath)) await unlink(tempKeyPath);
      if (existsSync(tempCsrPath)) await unlink(tempCsrPath);
    } catch {
      // Ignore cleanup errors
    }
    
    throw error;
  }
}

/**
 * Backs up the current key
 */
async function backupKey(
  keyId: string,
  vaultManager: VaultConfigManager,
  backupPath: string
): Promise<void> {
  await mkdir(backupPath, { recursive: true });
  
  const privateKey = await vaultManager.get(vaultPrivateKeyName(keyId), undefined, true);
  const certificate = await vaultManager.get(vaultCertificateName(keyId), undefined, true);
  
  if (privateKey && certificate) {
    const backupData = {
      keyId,
      privateKey,
      certificate,
      timestamp: new Date().toISOString()
    };
    
    const backupFile = join(backupPath, `${keyId}-backup.json`);
    await writeFile(backupFile, JSON.stringify(backupData, null, 2));
    
    console.log(`✅ Backed up key ${keyId} to ${backupFile}`);
  }
}

/**
 * Rotates keys using HashiCorp Vault (zero-downtime)
 */
export async function rotateVaultKeys(
  options: KeyRotationOptions
): Promise<KeyRotationResult> {
  try {
    if (!options.vaultManager) {
      throw new Error('Vault manager is required for Vault-based rotation');
    }
    
    if (!options.sslComApiKey) {
      throw new Error('SSL.com API key is required');
    }
    
    const dn = options.distinguishedName || {
      cn: 'Open Verifiable Engine',
      o: 'Open Verifiable',
      c: 'US'
    };
    
    // Determine key IDs
    const currentKeyId = options.currentKeyId || 'c2pa-cert-v1';
    const newKeyId = options.newKeyId || generateNextKeyId(currentKeyId);
    
    console.log('🔐 Starting Vault-based key rotation');
    console.log(`   Current: ${currentKeyId}`);
    console.log(`   New: ${newKeyId}`);
    
    // Step 1: Backup current key
    if (options.backupPath) {
      console.log('\n1️⃣  Backing up current key...');
      await backupKey(currentKeyId, options.vaultManager, options.backupPath);
    }
    
    // Step 2: Generate new key pair
    console.log('\n2️⃣  Generating new key pair...');
    const { privateKey } = await generateKeyPair();
    console.log('   ✅ Key pair generated');
    
    // Step 3: Generate CSR
    console.log('\n3️⃣  Generating CSR...');
    const csr = await generateCSR(privateKey, dn);
    console.log('   ✅ CSR generated');
    
    // Step 4: Request certificate from SSL.com
    console.log('\n4️⃣  Requesting certificate from SSL.com...');
    const certificate = await requestCertificateForRotation(options.sslComApiKey, csr, dn);
    console.log('   ✅ Certificate obtained');
    
    // Step 5: Store new key in Vault
    console.log('\n5️⃣  Storing new key in Vault...');
    await options.vaultManager.set(vaultPrivateKeyName(newKeyId), privateKey, true);
    await options.vaultManager.set(vaultCertificateName(newKeyId), certificate, false);
    console.log('   ✅ Stored in Vault');
    
    console.log('\n🎉 Key rotation complete!');
    console.log('\n📝 Next steps:');
    console.log(`   1. Update VAULT_KEY_ID environment variable to: ${newKeyId}`);
    console.log(`   2. Restart application: docker compose restart c2pa-server`);
    console.log(`   3. Keep old key for 30 days: ${currentKeyId}`);
    console.log(`   4. After 30 days, delete old key from Vault`);
    
    return {
      success: true,
      oldKeyId: currentKeyId,
      newKeyId: newKeyId,
      backupPath: options.backupPath,
      certificate: certificate
    };
    
  } catch (error) {
    console.error('❌ Key rotation failed:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

/**
 * Rotates keys using encrypted files (requires downtime)
 */
export async function rotateFileBasedKeys(
  options: KeyRotationOptions
): Promise<KeyRotationResult> {
  try {
    if (!options.password) {
      throw new Error('Password is required for file-based rotation');
    }
    
    if (!options.sslComApiKey) {
      throw new Error('SSL.com API key is required');
    }
    
    const dn = options.distinguishedName || {
      cn: 'Open Verifiable Engine',
      o: 'Open Verifiable',
      c: 'US'
    };
    
    console.log('🔐 Starting file-based key rotation');
    console.log('   ⚠️  This will require service restart (~30s downtime)');
    
    // Step 1: Backup current keys
    const backupDir = options.backupPath || `archive/${Date.now()}`;
    console.log(`\n1️⃣  Creating backup in ${backupDir}...`);
    await mkdir(backupDir, { recursive: true });
    
    // Backup existing files if they exist
    const filesToBackup = [
      'examples/certificate.pem',
      'examples/private_key.pk8.pem',
      'examples/private_key.encrypted.json'
    ];
    
    for (const file of filesToBackup) {
      if (existsSync(file)) {
        const content = await readFile(file);
        const filename = file.split('/').pop();
        await writeFile(join(backupDir, filename!), content);
      }
    }
    console.log('   ✅ Backup complete');
    
    // Step 2: Generate new key pair
    console.log('\n2️⃣  Generating new key pair...');
    const { privateKey } = await generateKeyPair();
    console.log('   ✅ Key pair generated');
    
    // Step 3: Generate CSR
    console.log('\n3️⃣  Generating CSR...');
    const csr = await generateCSR(privateKey, dn);
    console.log('   ✅ CSR generated');
    
    // Step 4: Request certificate
    console.log('\n4️⃣  Requesting certificate from SSL.com...');
    const certificate = await requestCertificateForRotation(options.sslComApiKey, csr, dn);
    console.log('   ✅ Certificate obtained');
    
    // Step 5: Encrypt private key
    console.log('\n5️⃣  Encrypting private key...');
    const encrypted = await encryptKey(privateKey, options.password);
    console.log('   ✅ Key encrypted');
    
    // Step 6: Save new files
    console.log('\n6️⃣  Saving new keys...');
    await writeFile('examples/certificate.pem', certificate);
    await saveEncryptedKey('examples/private_key.encrypted.json', encrypted);
    console.log('   ✅ Keys saved');
    
    console.log('\n🎉 Key rotation complete!');
    console.log('\n📝 Next steps:');
    console.log('   1. Rebuild Docker image: docker build -t openverifiable/open-verifiable-engine:latest .');
    console.log('   2. Push to Docker Hub: docker push openverifiable/open-verifiable-engine:latest');
    console.log('   3. Deploy to production: docker compose pull && docker compose up -d');
    console.log(`   4. Old keys backed up to: ${backupDir}`);
    
    return {
      success: true,
      backupPath: backupDir,
      certificate: certificate
    };
    
  } catch (error) {
    console.error('❌ Key rotation failed:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

/**
 * Generates next version key ID
 */
function generateNextKeyId(currentKeyId: string): string {
  const match = currentKeyId.match(/v(\d+)$/);
  if (match) {
    const version = parseInt(match[1]);
    return currentKeyId.replace(/v\d+$/, `v${version + 1}`);
  }
  return `${currentKeyId}-v2`;
}

/**
 * Validates that rotation is needed
 */
export async function checkRotationNeeded(
  certificatePath: string,
  daysBeforeExpiry: number = 30
): Promise<RotationCheckResult> {
  try {
    const { spawn } = await import('child_process');
    
    // Get certificate expiry date using openssl
    const expiryDate = await new Promise<string>((resolve, reject) => {
      const proc = spawn('openssl', ['x509', '-in', certificatePath, '-noout', '-enddate']);
      let output = '';
      
      proc.stdout?.on('data', (data) => {
        output += data.toString();
      });
      
      proc.on('close', (code) => {
        if (code === 0) {
          const match = output.match(/notAfter=(.+)/);
          if (match) resolve(match[1]);
          else reject(new Error('Could not parse expiry date'));
        } else {
          reject(new Error('Failed to read certificate'));
        }
      });
      
      proc.on('error', reject);
    });
    
    const expiry = new Date(expiryDate);
    const now = new Date();
    const msRemaining = expiry.getTime() - now.getTime();
    const daysRemaining = Math.floor(msRemaining / (1000 * 60 * 60 * 24));
    
    if (daysRemaining <= 0) {
      return {
        needed: true,
        daysRemaining,
        reason: 'Certificate has expired'
      };
    }
    
    if (daysRemaining <= daysBeforeExpiry) {
      return {
        needed: true,
        daysRemaining,
        reason: `Certificate expires in ${daysRemaining} days`
      };
    }
    
    return {
      needed: false,
      daysRemaining,
      reason: `Certificate valid for ${daysRemaining} more days`
    };
    
  } catch (error) {
    throw new Error(`Failed to check certificate expiry: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Check expiry using PEM bytes (e.g. cert read from Vault) without a persistent file.
 */
export async function checkRotationNeededFromPem(
  certificatePem: string,
  daysBeforeExpiry: number = 30
): Promise<RotationCheckResult> {
  const { tmpdir } = await import('os');
  const tmpPath = join(tmpdir(), `c2pa-rotation-check-${Date.now()}.pem`);
  await writeFile(tmpPath, certificatePem, 'utf-8');
  try {
    return await checkRotationNeeded(tmpPath, daysBeforeExpiry);
  } finally {
    try {
      await unlink(tmpPath);
    } catch {
      // ignore
    }
  }
}

/**
 * Load the active signing certificate from Vault and check expiry.
 */
export async function checkRotationNeededFromVault(
  vaultManager: VaultConfigManager,
  keyId: string,
  daysBeforeExpiry: number = 30
): Promise<RotationCheckResult> {
  const name = vaultCertificateName(keyId);
  const pem = await vaultManager.get(name, undefined, true);
  if (!pem || !String(pem).trim()) {
    throw new Error(
      `No certificate in Vault at "${name}". Set VAULT_KEY_ID to the active key id (same id the engine uses).`
    );
  }
  return checkRotationNeededFromPem(String(pem), daysBeforeExpiry);
}

/**
 * Logs rotation event
 */
export async function logRotation(result: KeyRotationResult, method: 'vault' | 'file'): Promise<void> {
  const logEntry = {
    timestamp: new Date().toISOString(),
    method,
    oldKeyId: result.oldKeyId,
    newKeyId: result.newKeyId,
    backupPath: result.backupPath,
    success: result.success,
    error: result.error,
    user: process.env.USER || 'unknown',
    hostname: process.env.HOSTNAME || 'unknown'
  };
  
  const logFile = 'key-rotation.log';
  const logLine = `
===================================
Date: ${logEntry.timestamp}
Method: ${method} (${method === 'vault' ? 'Zero Downtime' : 'Brief Downtime'})
Old Key: ${logEntry.oldKeyId || 'N/A'}
New Key: ${logEntry.newKeyId || 'N/A'}
Backup: ${logEntry.backupPath || 'N/A'}
Status: ${logEntry.success ? 'Success' : 'Failed'}
${logEntry.error ? `Error: ${logEntry.error}` : ''}
User: ${logEntry.user}
Server: ${logEntry.hostname}
===================================

`;
  
  try {
    const existingLog = existsSync(logFile) ? await readFile(logFile, 'utf-8') : '';
    await writeFile(logFile, existingLog + logLine);
    console.log(`\n📋 Rotation logged to: ${logFile}`);
  } catch (error) {
    console.warn('⚠️  Failed to write rotation log:', error);
  }
}

/**
 * Main rotation function - automatically selects method
 */
export async function rotateKeys(
  options: KeyRotationOptions
): Promise<KeyRotationResult> {
  // Determine rotation method
  const method = options.vaultManager ? 'vault' : 'file';
  
  console.log(`\n🔄 Key Rotation - ${method === 'vault' ? 'Zero Downtime' : 'File-Based'}`);
  console.log('='.repeat(60));
  
  // Perform rotation
  const result = method === 'vault'
    ? await rotateVaultKeys(options)
    : await rotateFileBasedKeys(options);
  
  // Log the rotation
  await logRotation(result, method);
  
  return result;
}

/**
 * Emergency rotation - for key compromise
 */
export async function emergencyRotation(
  options: KeyRotationOptions
): Promise<KeyRotationResult> {
  console.log('🚨 EMERGENCY KEY ROTATION');
  console.log('='.repeat(60));
  console.log('⚠️  Key compromise suspected - rotating immediately');
  
  // Force new key ID with timestamp
  const timestamp = Date.now();
  options.newKeyId = `c2pa-cert-emergency-${timestamp}`;
  
  const result = await rotateKeys(options);
  
  if (result.success) {
    console.log('\n⚠️  IMPORTANT: Old certificate should be revoked immediately');
    console.log('   Contact SSL.com support to revoke the compromised certificate');
  }
  
  return result;
}

