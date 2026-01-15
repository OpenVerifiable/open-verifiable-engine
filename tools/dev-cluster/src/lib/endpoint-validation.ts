/**
 * Endpoint validation for Logto configuration
 * Ensures OAuth redirect URIs use public URLs when external OAuth is enabled
 */

export interface ValidationOptions {
  hasExternalOAuth?: boolean;
  allowLocalhost?: boolean;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
  warnings?: string[];
}

/**
 * Check if hostname is a loopback address
 */
function isLoopback(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(normalized);
}

/**
 * Check if hostname is a private IP address
 */
function isPrivateIP(hostname: string): boolean {
  // Check for private IP ranges
  const privatePatterns = [
    /^10\./,           // 10.0.0.0/8
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./,  // 172.16.0.0/12
    /^192\.168\./,     // 192.168.0.0/16
    /^169\.254\./,     // Link-local
    /^fc00:/,          // IPv6 private
    /^fe80:/,          // IPv6 link-local
  ];
  
  return privatePatterns.some(pattern => pattern.test(hostname));
}

/**
 * Validate Logto endpoint URL
 */
export function validateEndpoint(
  endpoint: string,
  options: ValidationOptions = {}
): ValidationResult {
  let url: URL;
  
  try {
    url = new URL(endpoint);
  } catch (error) {
    return {
      valid: false,
      error: `Invalid URL: ${endpoint}`
    };
  }
  
  const warnings: string[] = [];
  const hostname = url.hostname;
  const isLoopbackAddr = isLoopback(hostname);
  const isPrivateAddr = isPrivateIP(hostname);
  
  // Check for loopback addresses
  if (isLoopbackAddr) {
    if (options.hasExternalOAuth && !options.allowLocalhost) {
      return {
        valid: false,
        error: 'Localhost/loopback not allowed for external OAuth. Set PUBLIC_LOGTO_DOMAIN or NGROK_LOGTO_DOMAIN.'
      };
    }
    warnings.push('Using localhost - external OAuth providers cannot reach callbacks');
  }
  
  // Check for private IP addresses
  if (isPrivateAddr && options.hasExternalOAuth && !options.allowLocalhost) {
    return {
      valid: false,
      error: 'Private IP addresses not allowed for external OAuth. Use a public domain.'
    };
  }
  
  // Check for https requirement (non-localhost)
  if (!isLoopbackAddr && !isPrivateAddr && url.protocol !== 'https:') {
    return {
      valid: false,
      error: 'HTTPS required for non-localhost endpoints'
    };
  }
  
  return {
    valid: true,
    warnings: warnings.length > 0 ? warnings : undefined
  };
}

/**
 * Validate that the running Logto instance is advertising the expected public issuer.
 *
 * This is a best-effort runtime check used by provisioning to catch the common
 * misconfiguration where the Logto container ENDPOINT is still localhost.
 *
 * Note: This requires Logto to be reachable on the internal admin port (localhost:3001).
 */
export async function validateLogtoEndpoint(expectedPublicUrl: string): Promise<void> {
  const discoveryUrl = 'http://localhost:3001/oidc/.well-known/openid-configuration';
  const response = await fetch(discoveryUrl);

  if (!response.ok) {
    throw new Error(`Failed to fetch Logto OIDC discovery: ${response.status} ${response.statusText}`);
  }

  const metadata = (await response.json()) as { issuer?: string };
  const actualIssuer = metadata.issuer || '';
  const expectedIssuer = `${expectedPublicUrl.replace(/\/$/, '')}/oidc`;

  if (actualIssuer !== expectedIssuer) {
    throw new Error(
      `Logto issuer mismatch:\n` +
        `  Expected: ${expectedIssuer}\n` +
        `  Actual:   ${actualIssuer}\n` +
        `  Fix: Recreate Logto container with correct PUBLIC_LOGTO_DOMAIN/NGROK_LOGTO_DOMAIN (docker-compose ENDPOINT must match public URL).`
    );
  }
}


