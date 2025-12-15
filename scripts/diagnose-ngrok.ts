#!/usr/bin/env node
/**
 * Ngrok Tunnel Diagnostic Script
 * 
 * Checks for common ngrok tunnel issues:
 * - Service availability on expected ports
 * - ngrok process status
 * - ngrok authtoken configuration
 * - Tunnel connectivity
 * - Domain conflicts
 */

import { execSync } from 'child_process';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';

interface DiagnosticResult {
  name: string;
  status: 'pass' | 'fail' | 'warn';
  message: string;
  details?: string;
}

const results: DiagnosticResult[] = [];

// Color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function log(message: string, color: keyof typeof colors = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function checkPort(port: number, serviceName: string): DiagnosticResult {
  try {
    const result = execSync(`lsof -i :${port} -t 2>/dev/null || true`, { encoding: 'utf-8' }).trim();
    if (result) {
      const pid = result.split('\n')[0];
      const processInfo = execSync(`ps -p ${pid} -o comm= 2>/dev/null || echo "unknown"`, { encoding: 'utf-8' }).trim();
      return {
        name: `${serviceName} (port ${port})`,
        status: 'pass',
        message: `Service is running (PID: ${pid}, Process: ${processInfo})`,
      };
    } else {
      return {
        name: `${serviceName} (port ${port})`,
        status: 'fail',
        message: `No service listening on port ${port}`,
        details: `Expected service: ${serviceName}`,
      };
    }
  } catch (error) {
    return {
      name: `${serviceName} (port ${port})`,
      status: 'warn',
      message: `Could not check port ${port}: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

function checkNgrokProcesses(): DiagnosticResult {
  try {
    const result = execSync(`pgrep -fl ngrok || true`, { encoding: 'utf-8' }).trim();
    if (result) {
      const processes = result.split('\n').filter(line => line.trim());
      return {
        name: 'ngrok processes',
        status: 'warn',
        message: `Found ${processes.length} ngrok process(es) running`,
        details: processes.join('\n'),
      };
    } else {
      return {
        name: 'ngrok processes',
        status: 'pass',
        message: 'No conflicting ngrok processes found',
      };
    }
  } catch (error) {
    return {
      name: 'ngrok processes',
      status: 'warn',
      message: `Could not check ngrok processes: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

function checkNgrokAuthtoken(): DiagnosticResult {
  const sources: string[] = [];
  
  // Check environment variable
  if (process.env.NGROK_AUTHTOKEN) {
    sources.push(`environment variable (length: ${process.env.NGROK_AUTHTOKEN.length})`);
  }

  // Check .env file in current directory and parent directories
  const envPaths = [
    join(process.cwd(), '.env'),
    join(process.cwd(), '..', '.env'),
    join(process.cwd(), '../..', '.env'),
    join(process.cwd(), '../../..', '.env'),
  ];

  for (const envPath of envPaths) {
    if (existsSync(envPath)) {
      try {
        const content = readFileSync(envPath, 'utf-8');
        const lines = content.split('\n');
        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('NGROK_AUTHTOKEN=') && !trimmed.startsWith('#')) {
            const value = trimmed.split('=')[1]?.trim();
            if (value && value.length > 0) {
              sources.push(`.env file: ${envPath} (length: ${value.length})`);
              break;
            }
          }
        }
      } catch (error) {
        // Continue to next path
      }
    }
  }

  // Check config files
  const home = homedir();
  const configPaths = [
    join(home, '.config', 'ngrok', 'ngrok.yml'),
    join(home, '.ngrok2', 'ngrok.yml'),
    join(home, '.ngrok', 'ngrok.yml'),
  ];

  for (const configPath of configPaths) {
    if (existsSync(configPath)) {
      try {
        const content = readFileSync(configPath, 'utf-8');
        if (content.includes('authtoken:')) {
          sources.push(`ngrok config: ${configPath}`);
        }
      } catch (error) {
        // Continue to next path
      }
    }
  }

  // Check Vault (if available)
  try {
    const vaultAddr = process.env.VAULT_ADDR || 'http://localhost:8200';
    const vaultToken = process.env.VAULT_TOKEN || 'dev-root-token';
    
    // Try to read from Vault using curl (since we might not have vault CLI)
    const vaultUrl = `${vaultAddr}/v1/kv/data/ove/config/NGROK_AUTHTOKEN`;
    try {
      const result = execSync(
        `curl -s -H "X-Vault-Token: ${vaultToken}" "${vaultUrl}" 2>/dev/null || true`,
        { encoding: 'utf-8', maxBuffer: 1024 * 1024 }
      );
      if (result && !result.includes('errors')) {
        try {
          const json = JSON.parse(result);
          if (json?.data?.data?.value) {
            sources.push(`Vault: ${vaultAddr} (length: ${json.data.data.value.length})`);
          }
        } catch {
          // Not valid JSON, ignore
        }
      }
    } catch {
      // Vault not accessible or curl failed, that's okay
    }
  } catch {
    // Vault check failed, that's okay
  }

  if (sources.length > 0) {
    return {
      name: 'ngrok authtoken',
      status: 'pass',
      message: `Authtoken found in: ${sources.join(', ')}`,
    };
  }

  return {
    name: 'ngrok authtoken',
    status: 'fail',
    message: 'No ngrok authtoken found',
    details: 'Set NGROK_AUTHTOKEN in .env file, environment variable, Vault (kv/ove/config/NGROK_AUTHTOKEN), or configure in ~/.config/ngrok/ngrok.yml',
  };
}

async function checkTunnelConnectivity(url: string, name: string): Promise<DiagnosticResult> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(url, {
      signal: controller.signal,
      headers: { 'ngrok-skip-browser-warning': 'true' },
    });

    clearTimeout(timeout);

    if (response.ok) {
      return {
        name: `${name} tunnel`,
        status: 'pass',
        message: `Tunnel is accessible and responding (${response.status})`,
      };
    } else {
      return {
        name: `${name} tunnel`,
        status: 'warn',
        message: `Tunnel is accessible but returned ${response.status}`,
      };
    }
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return {
        name: `${name} tunnel`,
        status: 'fail',
        message: 'Tunnel connection timed out',
        details: 'Service may not be running or tunnel may be broken',
      };
    }
    return {
      name: `${name} tunnel`,
      status: 'fail',
      message: `Tunnel connection failed: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

function checkEnvironmentVariables(): DiagnosticResult {
  const requiredVars = [
    'NGROK_AUTHTOKEN',
  ];

  const optionalVars = [
    'NGROK_DOMAIN',
    'NGROK_FRONTEND_DOMAIN',
    'NGROK_S3_DOMAIN',
    'NGROK_LOGTO_DOMAIN',
    'NGROK_STUDIO_DOMAIN',
    'OVE_PUBLIC_ENDPOINT',
    'CHEQD_STUDIO_URL',
  ];

  const missing: string[] = [];
  const found: string[] = [];

  for (const varName of requiredVars) {
    if (process.env[varName]) {
      found.push(varName);
    } else {
      missing.push(varName);
    }
  }

  const foundOptional: string[] = [];
  for (const varName of optionalVars) {
    if (process.env[varName]) {
      foundOptional.push(varName);
    }
  }

  if (missing.length > 0) {
    return {
      name: 'environment variables',
      status: 'fail',
      message: `Missing required variables: ${missing.join(', ')}`,
      details: foundOptional.length > 0 ? `Found optional: ${foundOptional.join(', ')}` : undefined,
    };
  }

  return {
    name: 'environment variables',
    status: 'pass',
    message: `All required variables found. Optional: ${foundOptional.length > 0 ? foundOptional.join(', ') : 'none'}`,
  };
}

async function main() {
  log('\n🔍 Ngrok Tunnel Diagnostic Tool\n', 'cyan');
  log('=' .repeat(60), 'blue');

  // Check services on expected ports
  log('\n📡 Checking service availability...', 'blue');
  results.push(checkPort(3000, 'Backend API'));
  results.push(checkPort(3001, 'Logto OIDC'));
  results.push(checkPort(3004, 'Studio Node'));
  results.push(checkPort(3900, 'S3/Garage'));
  results.push(checkPort(5173, 'Frontend'));

  // Check for conflicting ngrok processes
  log('\n🔌 Checking for ngrok processes...', 'blue');
  results.push(checkNgrokProcesses());

  // Check ngrok authtoken
  log('\n🔑 Checking ngrok authtoken...', 'blue');
  results.push(checkNgrokAuthtoken());

  // Check environment variables
  log('\n🌍 Checking environment variables...', 'blue');
  results.push(checkEnvironmentVariables());

  // Check tunnel connectivity if URLs are available
  log('\n🌐 Checking tunnel connectivity...', 'blue');
  if (process.env.OVE_PUBLIC_ENDPOINT) {
    const backendResult = await checkTunnelConnectivity(
      `${process.env.OVE_PUBLIC_ENDPOINT}/health`,
      'Backend'
    );
    results.push(backendResult);
  } else {
    results.push({
      name: 'Backend tunnel',
      status: 'warn',
      message: 'OVE_PUBLIC_ENDPOINT not set, skipping connectivity check',
    });
  }

  if (process.env.CHEQD_STUDIO_URL) {
    const studioResult = await checkTunnelConnectivity(
      process.env.CHEQD_STUDIO_URL,
      'Studio'
    );
    results.push(studioResult);
  }

  // Print results summary
  log('\n' + '='.repeat(60), 'blue');
  log('\n📊 Diagnostic Results Summary\n', 'cyan');

  let passCount = 0;
  let failCount = 0;
  let warnCount = 0;

  for (const result of results) {
    const icon = result.status === 'pass' ? '✅' : result.status === 'fail' ? '❌' : '⚠️';
    const color = result.status === 'pass' ? 'green' : result.status === 'fail' ? 'red' : 'yellow';
    
    log(`${icon} ${result.name}`, color);
    log(`   ${result.message}`, color);
    if (result.details) {
      log(`   Details: ${result.details}`, 'cyan');
    }
    log('');

    if (result.status === 'pass') passCount++;
    else if (result.status === 'fail') failCount++;
    else warnCount++;
  }

  // Print summary
  log('='.repeat(60), 'blue');
  log(`\nSummary: ${passCount} passed, ${warnCount} warnings, ${failCount} failed\n`, 
    failCount > 0 ? 'red' : warnCount > 0 ? 'yellow' : 'green');

  // Provide recommendations
  if (failCount > 0 || warnCount > 0) {
    log('\n💡 Recommendations:', 'yellow');
    
    const failedChecks = results.filter(r => r.status === 'fail');
    const warnedChecks = results.filter(r => r.status === 'warn');

    if (failedChecks.some(r => r.name.includes('port'))) {
      log('   1. Start the missing services on the expected ports', 'yellow');
    }

    if (failedChecks.some(r => r.name.includes('authtoken'))) {
      log('   2. Set NGROK_AUTHTOKEN environment variable or configure in ngrok config file', 'yellow');
      log('      Get your token from: https://dashboard.ngrok.com/get-started/your-authtoken', 'yellow');
    }

    if (warnedChecks.some(r => r.name.includes('ngrok processes'))) {
      log('   3. Stop conflicting ngrok processes: pkill ngrok', 'yellow');
    }

    if (failedChecks.some(r => r.name.includes('tunnel'))) {
      log('   4. Restart the server to recreate tunnels', 'yellow');
      log('   5. Check if static domains are already in use', 'yellow');
    }

    if (failedChecks.some(r => r.name.includes('environment'))) {
      log('   6. Set required environment variables or check your configuration', 'yellow');
    }
  }

  // Exit with appropriate code
  process.exit(failCount > 0 ? 1 : 0);
}

main().catch((error) => {
  log(`\n❌ Diagnostic script failed: ${error instanceof Error ? error.message : String(error)}`, 'red');
  process.exit(1);
});

