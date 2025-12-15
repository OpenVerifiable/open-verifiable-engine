/**
 * Environment Variable Manager
 * 
 * Utilities for managing and syncing environment variables across services
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, resolve } from 'path';
import { execa } from 'execa';
import chalk from 'chalk';
import { SHARED_VARIABLES, SERVICE_CONFIGS, type SharedVariable } from '../config/service-env-mappings.js';
import { getSecret } from './env-loader.js';

/**
 * Parse .env file into key-value pairs, preserving comments and structure
 */
export function parseEnvFileStructured(filePath: string): {
  variables: Map<string, string>;
  lines: string[];  // Original lines for preserving structure
} {
  const variables = new Map<string, string>();
  const lines: string[] = [];
  
  if (!existsSync(filePath)) {
    return { variables, lines };
  }
  
  try {
    const content = readFileSync(filePath, 'utf-8');
    const fileLines = content.split('\n');
    
    for (const line of fileLines) {
      lines.push(line);
      const trimmed = line.trim();
      
      // Skip empty lines and comments
      if (!trimmed || trimmed.startsWith('#')) {
        continue;
      }
      
      // Parse KEY=VALUE
      const match = trimmed.match(/^([^=:#]+)=(.*)$/);
      if (match) {
        const key = match[1].trim();
        let value = match[2].trim();
        
        // Remove quotes
        if ((value.startsWith('"') && value.endsWith('"')) || 
            (value.startsWith("'") && value.endsWith("'"))) {
          value = value.slice(1, -1);
        }
        
        variables.set(key, value);
      }
    }
  } catch (error) {
    console.warn(chalk.yellow(`Warning: Could not parse .env file: ${error instanceof Error ? error.message : 'Unknown error'}`));
  }
  
  return { variables, lines };
}

/**
 * Update or add a variable in .env file, preserving structure
 */
export function updateEnvVariable(
  lines: string[],
  key: string,
  value: string
): string[] {
  const updatedLines = [...lines];
  let found = false;
  
  for (let i = 0; i < updatedLines.length; i++) {
    const line = updatedLines[i].trim();
    
    // Check if this line defines our key
    const match = line.match(/^([^=:#]+)=/);
    if (match && match[1].trim() === key) {
      // Update existing line
      updatedLines[i] = `${key}="${value}"`;
      found = true;
      break;
    }
  }
  
  // If not found, append to end
  if (!found) {
    updatedLines.push(`${key}="${value}"`);
  }
  
  return updatedLines;
}

/**
 * Load shared variables from all service .env files
 */
export function loadSharedVariables(engineRoot: string): Map<string, string> {
  const sharedValues = new Map<string, string>();
  
  for (const serviceConfig of SERVICE_CONFIGS) {
    if (!serviceConfig.enabled) continue;
    
    const envPath = resolve(engineRoot, serviceConfig.envPath);
    if (!existsSync(envPath)) continue;
    
    const { variables } = parseEnvFileStructured(envPath);
    
    // Map service-specific variables to canonical names
    for (const sharedVar of SHARED_VARIABLES) {
      const serviceVarName = sharedVar.services[serviceConfig.name];
      if (serviceVarName && variables.has(serviceVarName)) {
        const value = variables.get(serviceVarName)!;
        
        // Use first non-empty value found
        if (!sharedValues.has(sharedVar.canonical) || !sharedValues.get(sharedVar.canonical)) {
          sharedValues.set(sharedVar.canonical, value);
        }
      }
    }
  }
  
  return sharedValues;
}

/**
 * Read Logto-generated variables from shared Docker volume
 */
export async function readLogtoGeneratedVars(
  engineRoot: string
): Promise<Map<string, string>> {
  const logtoVars = new Map<string, string>();
  
  try {
    // Get compose project name from directory or env var
    const composeDir = join(engineRoot, 'tools/dev-cluster');
    const composeProjectName = process.env.COMPOSE_PROJECT_NAME || 
      composeDir.split('/').pop() || 'dev-cluster';
    const volumeName = `${composeProjectName}_logto_config`;
    
    // Read from Docker volume
    const result = await execa('docker', [
      'run',
      '--rm',
      '-v',
      `${volumeName}:/shared`,
      'alpine',
      'sh',
      '-c',
      'cat /shared/.env.logto 2>/dev/null || echo ""'
    ], {
      cwd: engineRoot,
      timeout: 10000
    });
    
    if (result.stdout) {
      const lines = result.stdout.split('\n');
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        
        const match = trimmed.match(/^([^=]+)=(.*)$/);
        if (match) {
          const key = match[1].trim();
          let value = match[2].trim();
          
          // Remove quotes
          if ((value.startsWith('"') && value.endsWith('"')) || 
              (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
          }
          
          logtoVars.set(key, value);
        }
      }
    }
  } catch (error) {
    // Volume might not exist yet, that's okay
    console.warn(chalk.yellow(`Warning: Could not read Logto volume: ${error instanceof Error ? error.message : 'Unknown error'}`));
  }
  
  return logtoVars;
}

/**
 * Query Logto API for role IDs
 */
export async function queryLogtoRoleIds(
  logtoEndpoint: string,
  m2mAppId: string,
  m2mAppSecret: string
): Promise<Map<string, string>> {
  const roleIds = new Map<string, string>();
  
  try {
    // Get access token using M2M credentials
    const tokenResponse = await fetch(`${logtoEndpoint}/oidc/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: m2mAppId,
        client_secret: m2mAppSecret,
        resource: 'https://default.logto.app/api',
        scope: 'all'
      })
    });
    
    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text();
      throw new Error(`Failed to get access token: ${tokenResponse.status} ${tokenResponse.statusText} - ${errorText}`);
    }
    
    const tokenData = await tokenResponse.json();
    const accessToken = tokenData.access_token;
    
    if (!accessToken) {
      throw new Error('No access token in response');
    }
    
    // Query roles
    const rolesResponse = await fetch(`${logtoEndpoint}/api/roles?type=User`, {
      headers: {
        'Authorization': `Bearer ${accessToken}`
      }
    });
    
    if (!rolesResponse.ok) {
      throw new Error(`Failed to query roles: ${rolesResponse.statusText}`);
    }
    
    const roles = await rolesResponse.json();
    
    // Map role names to IDs
    for (const role of roles) {
      if (role.name === 'Portal') {
        roleIds.set('LOGTO_DEFAULT_ROLE_ID', role.id);
      } else if (role.name === 'Testnet') {
        roleIds.set('LOGTO_TESTNET_ROLE_ID', role.id);
      } else if (role.name === 'Mainnet') {
        roleIds.set('LOGTO_MAINNET_ROLE_ID', role.id);
      }
    }
  } catch (error) {
    console.warn(chalk.yellow(`Warning: Could not query Logto roles: ${error instanceof Error ? error.message : 'Unknown error'}`));
  }
  
  return roleIds;
}

/**
 * Derive ngrok URLs from domain configuration
 */
export function deriveNgrokUrls(
  sharedValues: Map<string, string>
): Map<string, string> {
  const derived = new Map<string, string>();
  
  // Derive OVE_PUBLIC_ENDPOINT from NGROK_DOMAIN
  const ngrokDomain = sharedValues.get('NGROK_DOMAIN');
  if (ngrokDomain) {
    derived.set('OVE_PUBLIC_ENDPOINT', `https://${ngrokDomain}`);
  }
  
  // Derive CHEQD_STUDIO_URL from NGROK_STUDIO_DOMAIN
  const studioDomain = sharedValues.get('NGROK_STUDIO_DOMAIN');
  if (studioDomain) {
    const studioUrl = `https://${studioDomain}`;
    derived.set('CHEQD_STUDIO_URL', studioUrl);
    derived.set('APPLICATION_BASE_URL', studioUrl);
  }
  
  // Derive VITE_LOGTO_ENDPOINT from NGROK_LOGTO_DOMAIN
  const logtoDomain = sharedValues.get('NGROK_LOGTO_DOMAIN');
  if (logtoDomain) {
    derived.set('VITE_LOGTO_ENDPOINT', `https://${logtoDomain}`);
  }
  
  // Derive VITE_PUBLIC_URL from NGROK_FRONTEND_DOMAIN
  const frontendDomain = sharedValues.get('NGROK_FRONTEND_DOMAIN');
  if (frontendDomain) {
    derived.set('VITE_PUBLIC_URL', `https://${frontendDomain}`);
  }
  
  // Derive VITE_API_URL from OVE_PUBLIC_ENDPOINT
  const publicEndpoint = derived.get('OVE_PUBLIC_ENDPOINT') || sharedValues.get('OVE_PUBLIC_ENDPOINT');
  if (publicEndpoint) {
    derived.set('VITE_API_URL', publicEndpoint);
  }
  
  // Derive OVE_S3_ENDPOINT from NGROK_S3_DOMAIN
  const s3Domain = sharedValues.get('NGROK_S3_DOMAIN');
  if (s3Domain) {
    derived.set('OVE_S3_ENDPOINT', `https://${s3Domain}`);
  }
  
  // LOGTO_DEFAULT_RESOURCE_URL should be the Management API resource URL
  // Studio uses this resource to authenticate with Logto's Management API
  // Default is https://default.logto.app/api (the standard Management API resource)
  // This is set by the user or defaults in docker-compose, not derived
  
  return derived;
}

/**
 * Apply transformer function if needed
 */
export async function applyTransformer(
  value: string,
  sharedVar: SharedVariable,
  fromService: string,
  toService: string
): Promise<string> {
  if (!sharedVar.transformer) {
    return value;
  }
  
  try {
    return await sharedVar.transformer(value, fromService, toService);
  } catch (error) {
    throw new Error(`Transformation failed for ${sharedVar.canonical}: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Sync shared variables across all service .env files
 */
export async function syncSharedVariables(
  engineRoot: string,
  sharedValues: Map<string, string>,
  options: { dryRun?: boolean; verbose?: boolean } = {}
): Promise<{ updated: string[]; errors: Array<{ service: string; error: string }> }> {
  const updated: string[] = [];
  const errors: Array<{ service: string; error: string }> = [];
  
  for (const serviceConfig of SERVICE_CONFIGS) {
    if (!serviceConfig.enabled) continue;
    
    try {
      const envPath = resolve(engineRoot, serviceConfig.envPath);
      
      // Load existing .env or use template
      let { variables, lines } = parseEnvFileStructured(envPath);
      
      // If .env doesn't exist but template does, use template
      if (lines.length === 0 && serviceConfig.templatePath) {
        const templatePath = resolve(engineRoot, serviceConfig.templatePath);
        if (existsSync(templatePath)) {
          const template = parseEnvFileStructured(templatePath);
          lines = template.lines;
          variables = template.variables;
        }
      }
      
      let modified = false;
      
      // Update variables
      for (const sharedVar of SHARED_VARIABLES) {
        const serviceVarName = sharedVar.services[serviceConfig.name];
        if (!serviceVarName) continue; // This service doesn't use this variable
        
        const canonicalValue = sharedValues.get(sharedVar.canonical);
        if (!canonicalValue) continue; // No value to sync
        
        const currentValue = variables.get(serviceVarName);
        
        // Check if we need transformation
        let transformedValue = canonicalValue;
        if (sharedVar.transformer && currentValue !== canonicalValue) {
          // Find which service has the current value to determine transformation direction
          let _fromService = '';
          for (const [svcName, varName] of Object.entries(sharedVar.services)) {
            if (varName === serviceVarName) {
              _fromService = svcName;
              break;
            }
          }
          
          // Find source service
          for (const [svcName, varName] of Object.entries(sharedVar.services)) {
            const svcPath = resolve(engineRoot, SERVICE_CONFIGS.find(s => s.name === svcName)?.envPath || '');
            if (existsSync(svcPath)) {
              const { variables: svcVars } = parseEnvFileStructured(svcPath);
              if (svcVars.has(varName) && svcVars.get(varName) === canonicalValue) {
                try {
                  transformedValue = await applyTransformer(canonicalValue, sharedVar, svcName, serviceConfig.name);
                } catch (error) {
                  if (options.verbose) {
                    console.warn(chalk.yellow(`  ⚠️  Transformation failed for ${sharedVar.canonical}: ${error instanceof Error ? error.message : 'Unknown error'}`));
                  }
                  continue; // Skip this variable if transformation fails
                }
                break;
              }
            }
          }
        }
        
        // Update if different or missing
        if (currentValue !== transformedValue) {
          if (options.verbose) {
            const displayValue = sharedVar.secret ? '***' : transformedValue;
            console.log(chalk.gray(`  ${serviceConfig.name}: ${serviceVarName} = ${displayValue}`));
          }
          
          lines = updateEnvVariable(lines, serviceVarName, transformedValue);
          modified = true;
        }
      }
      
      if (modified) {
        if (!options.dryRun) {
          // Ensure directory exists
          const { mkdirSync } = await import('fs');
          const { dirname } = await import('path');
          mkdirSync(dirname(envPath), { recursive: true });
          
          writeFileSync(envPath, lines.join('\n'));
        }
        updated.push(serviceConfig.name);
      }
      
    } catch (error: any) {
      errors.push({
        service: serviceConfig.name,
        error: error.message || 'Unknown error'
      });
    }
  }
  
  return { updated, errors };
}

/**
 * Prompt for missing required variables
 */
export async function promptForMissingVariables(
  sharedValues: Map<string, string>,
  envVars: Record<string, string> = {}
): Promise<Map<string, string>> {
  const updatedValues = new Map(sharedValues);
  
  for (const sharedVar of SHARED_VARIABLES) {
    if (!sharedVar.required) continue;
    
    if (!updatedValues.has(sharedVar.canonical) || !updatedValues.get(sharedVar.canonical)) {
      // Check if available in envVars
      if (envVars[sharedVar.canonical]) {
        updatedValues.set(sharedVar.canonical, envVars[sharedVar.canonical]);
        continue;
      }
      
      // Prompt user
      const value = await getSecret(envVars, sharedVar.canonical, {
        message: `${sharedVar.description}:`,
        type: sharedVar.secret ? 'password' : 'input'
      });
      
      updatedValues.set(sharedVar.canonical, value);
    }
  }
  
  return updatedValues;
}


