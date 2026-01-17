#!/usr/bin/env node
/**
 * Setup script for Python dependencies and C2PA certificates for PDF signing
 * This script:
 * 1. Checks for Python 3 and installs c2pie if needed
 * 2. Checks for RSA certificates and optionally fetches them from C2PA Tool API
 */

import { spawn } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { createInterface } from 'readline';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PACKAGE_ROOT = join(__dirname, '..');
const REQUIREMENTS_FILE = join(PACKAGE_ROOT, 'python', 'requirements.txt');
const CERT_DIR = join(PACKAGE_ROOT, 'tests', 'fixtures', 'certs');
const RSA_KEY_PATH = join(CERT_DIR, 'private_key.pk8.pem');
const RSA_CERT_PATH = join(CERT_DIR, 'certificate.pem');
const CSR_PATH = join(CERT_DIR, 'request.csr.pem');
const C2PA_API_URL = 'https://api.c2patool.io/v1/certificate-requests';
const RSA_PROFILE_ID = '6ba3b70c-38fe-44c3-803f-910c5873d1d6';

function runCommand(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const proc = spawn(command, args, {
      stdio: 'inherit',
      shell: true,
      ...options,
    });

    proc.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`Command failed with exit code ${code}`));
      }
    });

    proc.on('error', (error) => {
      reject(error);
    });
  });
}

async function checkPythonAvailable(pythonPath = 'python3') {
  return new Promise((resolve) => {
    const python = spawn(pythonPath, ['--version']);
    python.on('close', (code) => {
      resolve(code === 0);
    });
    python.on('error', () => {
      resolve(false);
    });
  });
}

async function checkC2pieInstalled(pythonPath = 'python3') {
  return new Promise((resolve) => {
    const python = spawn(pythonPath, ['-c', 'import c2pie']);
    python.on('close', (code) => {
      resolve(code === 0);
    });
    python.on('error', () => {
      resolve(false);
    });
  });
}

/**
 * Prompts user for input
 */
function prompt(question) {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

/**
 * Checks if RSA certificates exist and are valid
 */
async function checkRSACertificates() {
  if (!existsSync(RSA_KEY_PATH) || !existsSync(RSA_CERT_PATH)) {
    return { exists: false, isRSA: false };
  }

  // Check if key is RSA
  return new Promise((resolve) => {
    const proc = spawn('openssl', ['pkey', '-in', RSA_KEY_PATH, '-text', '-noout']);
    let output = '';
    
    proc.stdout?.on('data', (data) => {
      output += data.toString();
    });

    proc.on('close', (code) => {
      if (code === 0) {
        const isRSA = output.includes('RSA') || output.includes('rsassaPss');
        resolve({ exists: true, isRSA });
      } else {
        resolve({ exists: true, isRSA: false });
      }
    });

    proc.on('error', () => {
      resolve({ exists: true, isRSA: false });
    });
  });
}

/**
 * Verifies that a CSR is RSA (not EC)
 */
async function verifyCSRIsRSA(csrPath) {
  return new Promise((resolve, reject) => {
    const proc = spawn('openssl', ['req', '-in', csrPath, '-text', '-noout']);
    let output = '';
    
    proc.stdout?.on('data', (data) => {
      output += data.toString();
    });

    proc.stderr?.on('data', (data) => {
      output += data.toString();
    });

    proc.on('close', (code) => {
      if (code === 0) {
        // Check for RSA indicators
        const isRSA = output.includes('rsaEncryption') || 
                     output.includes('Public Key Algorithm: rsa') ||
                     (output.includes('RSA') && !output.includes('id-ecPublicKey'));
        
        // Check for EC indicators (should NOT be present)
        const isEC = output.includes('id-ecPublicKey') || 
                    output.includes('prime256v1') || 
                    output.includes('secp256r1') ||
                    output.includes('ASN1 OID: prime256v1');
        
        if (isEC) {
          reject(new Error('CSR is EC (not RSA). The CSR contains an EC public key, but RSA is required.'));
        } else if (!isRSA) {
          reject(new Error('CSR key type could not be verified as RSA.'));
        } else {
          resolve(true);
        }
      } else {
        reject(new Error(`Failed to verify CSR: openssl exited with code ${code}`));
      }
    });

    proc.on('error', (error) => {
      reject(new Error(`Failed to verify CSR: ${error.message}`));
    });
  });
}

/**
 * Generates RSA key and CSR
 */
async function generateRSAKeyAndCSR(cn = 'OpenVerifiable', org = 'OVE', country = 'US') {
  mkdirSync(CERT_DIR, { recursive: true });

  console.log('  Generating RSA private key...');
  
  // Generate RSA key (2048 bits) - this ensures RSA, not EC
  await new Promise((resolve, reject) => {
    const proc = spawn('openssl', [
      'genpkey',
      '-algorithm', 'RSA',
      '-pkeyopt', 'rsa_keygen_bits:2048',
      '-out', RSA_KEY_PATH,
    ], { stdio: 'inherit' });

    proc.on('close', (code) => code === 0 ? resolve() : reject(new Error('RSA key generation failed')));
    proc.on('error', reject);
  });

  console.log('  Generating CSR from RSA key...');

  // Generate CSR from the RSA key
  await new Promise((resolve, reject) => {
    const proc = spawn('openssl', [
      'req', '-new',
      '-key', RSA_KEY_PATH,
      '-out', CSR_PATH,
      '-subj', `/C=${country}/O=${org}/CN=${cn}`,
    ], { stdio: 'inherit' });

    proc.on('close', (code) => code === 0 ? resolve() : reject(new Error('CSR generation failed')));
    proc.on('error', reject);
  });

  // Verify the CSR is RSA before returning
  console.log('  Verifying CSR is RSA...');
  await verifyCSRIsRSA(CSR_PATH);

  // Read CSR content
  const csrContent = readFileSync(CSR_PATH, 'utf-8');
  return csrContent;
}

/**
 * Fetches certificate from C2PA Tool API
 */
async function fetchCertificateFromAPI(apiKey, csrContent, conformingProductId, cn, org, country) {
  const payload = {
    certificate_profile_id: RSA_PROFILE_ID,
    certificate_signing_request: csrContent,
    conforming_product_id: conformingProductId,
    experimental: { CN: cn, O: org, C: country },
  };

  const response = await fetch(C2PA_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`API request failed: ${response.status} ${errorText}`);
  }

  const data = await response.json();
  
  // Handle different response formats
  if (data.certificates && data.certificates[0] && data.certificates[0].pem) {
    return data.certificates[0].pem;
  } else if (data.certificate) {
    return data.certificate;
  } else if (data.signed_certificate) {
    return data.signed_certificate;
  } else {
    throw new Error(`Unexpected API response format: ${JSON.stringify(data)}`);
  }
}

/**
 * Sets up RSA certificates for PDF signing
 */
async function setupRSACertificates() {
  console.log('\n🔐 Checking RSA certificates for PDF signing...\n');

  const certStatus = await checkRSACertificates();
  const forceReplace = process.env.C2PA_FORCE_REPLACE === 'true' || process.env.C2PA_FORCE_REPLACE === '1';

  // Check for environment variables for non-interactive mode
  const apiKey = process.env.C2PA_API_KEY;
  const cn = process.env.C2PA_CN || 'OpenVerifiable';
  const org = process.env.C2PA_ORG || 'OVE';
  const country = process.env.C2PA_COUNTRY || 'US';
  const productId = process.env.C2PA_PRODUCT_ID;
  const hasEnvVars = !!apiKey;

  if (certStatus.exists && certStatus.isRSA && !forceReplace) {
    console.log('✅ RSA certificates already configured.\n');
    if (hasEnvVars) {
      console.log('   To replace existing certificates, set C2PA_FORCE_REPLACE=true\n');
    }
    return true;
  }

  if (certStatus.exists && !certStatus.isRSA) {
    console.log('⚠️  Existing certificates are EC keys (not RSA).');
    console.log('   PDF signing requires RSA-PSS keys.');
    console.log('');
  }

  if (certStatus.exists && forceReplace) {
    console.log('🔄 Force replace enabled - will generate new RSA certificates...\n');
  }

  // Declare variables that will be used later
  let finalApiKey, finalCn, finalOrg, finalCountry, finalProductId;

  // Non-interactive mode: require API key in environment
  if (!hasEnvVars && (process.env.CI || !process.stdin.isTTY)) {
    console.log('⚠️  Running in non-interactive mode. Skipping certificate setup.');
    console.log('   Set C2PA_API_KEY environment variable to enable non-interactive setup.');
    console.log('   Or run "npm run setup-python" manually for interactive certificate setup.\n');
    return false;
  }

  // Interactive mode: prompt user
  if (!hasEnvVars) {
    const setupCerts = await prompt('Would you like to fetch RSA certificates from C2PA Tool API? (yes/no): ');
    
    if (setupCerts.toLowerCase() !== 'yes' && setupCerts.toLowerCase() !== 'y') {
      console.log('\n   Skipping certificate setup.');
      console.log('   You can set up certificates later by running: npm run setup-python');
      console.log('   Or manually at https://api.c2patool.io/\n');
      return false;
    }

    console.log('\n📝 Certificate Setup\n');

    const interactiveApiKey = await prompt('Enter your C2PA Tool API key (from https://api.c2patool.io/): ');
    if (!interactiveApiKey || interactiveApiKey.trim() === '') {
      console.log('\n❌ API key is required. Skipping certificate setup.\n');
      return false;
    }

    const interactiveCn = await prompt('Common Name (CN) [OpenVerifiable]: ') || 'OpenVerifiable';
    const interactiveOrg = await prompt('Organization (O) [OVE]: ') || 'OVE';
    const interactiveCountry = await prompt('Country Code (C) [US]: ') || 'US';
    
    // Generate UUID (Node 16+ has crypto.randomUUID, fallback for older versions)
    let interactiveProductId = await prompt('Conforming Product ID (UUID) [random]: ');
    if (!interactiveProductId || interactiveProductId.trim() === '') {
      try {
        const { randomUUID } = await import('crypto');
        interactiveProductId = randomUUID();
      } catch {
        interactiveProductId = `${Date.now()}-${Math.random().toString(36).substring(2)}`;
      }
    }

    // Use interactive values
    finalApiKey = interactiveApiKey.trim();
    finalCn = interactiveCn;
    finalOrg = interactiveOrg;
    finalCountry = interactiveCountry;
    finalProductId = interactiveProductId;
  } else {
    // Use environment variables
    console.log('\n📝 Certificate Setup (using environment variables)\n');
    console.log(`   CN: ${cn}`);
    console.log(`   O: ${org}`);
    console.log(`   C: ${country}`);
    
    finalProductId = productId;
    if (!finalProductId || finalProductId.trim() === '') {
      try {
        const { randomUUID } = await import('crypto');
        finalProductId = randomUUID();
        console.log(`   Product ID: ${finalProductId} (generated)`);
      } catch {
        finalProductId = `${Date.now()}-${Math.random().toString(36).substring(2)}`;
        console.log(`   Product ID: ${finalProductId} (generated)`);
      }
    } else {
      console.log(`   Product ID: ${finalProductId}`);
    }

    finalApiKey = apiKey.trim();
    finalCn = cn;
    finalOrg = org;
    finalCountry = country;
  }

  console.log('\n📦 Generating keys and requesting certificate...\n');

  try {
    // Generate RSA key and CSR
    const csrContent = await generateRSAKeyAndCSR(finalCn, finalOrg, finalCountry);
    console.log('  ✅ RSA key and CSR generated and verified');

    // Fetch certificate from API (will issue RSA certificate matching the RSA CSR)
    console.log('  🌐 Requesting RSA certificate from C2PA Tool API...');
    const certificate = await fetchCertificateFromAPI(finalApiKey, csrContent, finalProductId, finalCn, finalOrg, finalCountry);
    
    // Save certificate
    writeFileSync(RSA_CERT_PATH, certificate);
    console.log('  ✅ Certificate saved');

    console.log('\n✅ RSA certificates configured successfully!');
    console.log(`   Private key: ${RSA_KEY_PATH}`);
    console.log(`   Certificate: ${RSA_CERT_PATH}\n`);
    
    return true;
  } catch (error) {
    console.error('\n❌ Failed to fetch certificate from API:');
    console.error(`   ${error.message}`);
    console.error('\n   You can obtain certificates manually from https://api.c2patool.io/');
    console.error('   See packages/ove-c2pa/CERTIFICATES.md for instructions.\n');
    return false;
  }
}

async function main() {
  const pythonPath = process.env.OVE_PYTHON_PATH || 'python3';

  console.log('🔍 Checking Python dependencies for PDF signing...\n');

  // Check Python availability
  const pythonAvailable = await checkPythonAvailable(pythonPath);
  if (!pythonAvailable) {
    console.error('❌ Python 3 is not available.');
    console.error(`   Tried: ${pythonPath}`);
    console.error('   Please install Python 3 or set OVE_PYTHON_PATH environment variable.');
    console.error('   PDF signing will not be available.\n');
    process.exit(0); // Don't fail the install, just warn
    return;
  }

  console.log(`✅ Python 3 found at: ${pythonPath}`);

  // Check if c2pie is already installed
  const c2pieInstalled = await checkC2pieInstalled(pythonPath);
  if (c2pieInstalled) {
    console.log('✅ c2pie is already installed.\n');
    return;
  }

  // Install c2pie in virtual environment
  const venvPath = join(PACKAGE_ROOT, '.venv');
  const venvPython = join(venvPath, 'bin', 'python3');
  const venvPip = join(venvPath, 'bin', 'pip');

  // Check if venv exists
  let venvExists = existsSync(venvPython);

  if (!venvExists) {
    console.log('📦 Creating Python virtual environment...');
    try {
      // Ensure the parent directory exists
      const venvParent = dirname(venvPath);
      if (!existsSync(venvParent)) {
        mkdirSync(venvParent, { recursive: true });
      }
      
      await runCommand(pythonPath, ['-m', 'venv', venvPath], { stdio: 'inherit', shell: false });
      
      // Verify the venv was created successfully
      venvExists = existsSync(venvPython);
      if (!venvExists) {
        throw new Error('Virtual environment was not created successfully');
      }
      
      console.log('✅ Virtual environment created\n');
    } catch (error) {
      console.error('❌ Failed to create virtual environment.');
      console.error(`   Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
      console.error('   Create it manually:');
      console.error(`   cd ${PACKAGE_ROOT}`);
      console.error('   python3 -m venv .venv');
      console.error('   .venv/bin/pip install c2pie\n');
      process.exit(0);
    }
  }

  // Double-check venv exists before using it
  if (!existsSync(venvPython)) {
    console.error('❌ Virtual environment Python not found at:', venvPython);
    console.error('   Please run: python3 -m venv .venv\n');
    process.exit(0);
  }

  console.log('📦 Installing c2pie from local development version...');
  try {
    await runCommand(venvPip, ['install', '-r', REQUIREMENTS_FILE], { stdio: 'inherit', shell: false });
    console.log('✅ c2pie installed successfully!\n');
    console.log('   Note: Poetry-based packages don\'t support editable installs via pip.');
    console.log('   To update after changes, run: .venv/bin/pip install --force-reinstall --no-deps ../../../open-verifiable-c2pie\n');
  } catch (error) {
    console.error('❌ Failed to install c2pie.');
    console.error('   Install manually:');
    console.error(`   cd ${PACKAGE_ROOT}`);
    console.error('   .venv/bin/pip install ../../../open-verifiable-c2pie\n');
    process.exit(0);
  }

  // Setup RSA certificates
  await setupRSACertificates();
}

main().catch((error) => {
  console.error('❌ Setup script failed:', error);
  process.exit(0); // Don't fail the install
});

