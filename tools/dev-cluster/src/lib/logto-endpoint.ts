/**
 * Configuration result from endpoint detection
 */
export interface EndpointConfig {
  endpoint: string;
  source: 'env' | 'ngrok' | 'vite' | 'fallback';
  warnings: string[];
}

function normalizeHttpsDomain(input: string): string | undefined {
  const v = input.trim();
  if (!v) return undefined;
  if (v.startsWith('http://') || v.startsWith('https://')) return v;
  return `https://${v}`;
}

/**
 * Derive public Logto URL from canonical environment variables.
 *
 * Priority order:
 * 1) PUBLIC_LOGTO_DOMAIN (production canonical)
 * 2) NGROK_LOGTO_DOMAIN (dev canonical)
 * 3) VITE_LOGTO_ENDPOINT (frontend-derived fallback; optional)
 * 4) http://127.0.0.1:3001 (local fallback)
 *
 * NEVER reads ENDPOINT (only derived in docker-compose.yml for Logto).
 *
 * Note on localhost: some OAuth providers reject "localhost" even for dev.
 * We normalize hostname "localhost" -> "127.0.0.1" for loopback compatibility.
 */
export function detectLogtoEndpoint(): EndpointConfig {
  const warnings: string[] = [];

  // 1) PUBLIC_LOGTO_DOMAIN
  const publicFromEnv = process.env.PUBLIC_LOGTO_DOMAIN
    ? normalizeHttpsDomain(process.env.PUBLIC_LOGTO_DOMAIN)
    : undefined;
  if (publicFromEnv) {
    return finalizeEndpoint(publicFromEnv, 'env', warnings);
  }

  // 2) NGROK_LOGTO_DOMAIN
  const ngrokFromEnv = process.env.NGROK_LOGTO_DOMAIN
    ? normalizeHttpsDomain(process.env.NGROK_LOGTO_DOMAIN)
    : undefined;
  if (ngrokFromEnv) {
    return finalizeEndpoint(ngrokFromEnv, 'ngrok', warnings);
  }

  // 3) VITE_LOGTO_ENDPOINT (optional fallback)
  const viteFromEnv = process.env.VITE_LOGTO_ENDPOINT?.trim();
  if (viteFromEnv) {
    warnings.push(
      'Using VITE_LOGTO_ENDPOINT as a fallback. Prefer PUBLIC_LOGTO_DOMAIN or NGROK_LOGTO_DOMAIN for backend/config scripts.'
    );
    return finalizeEndpoint(viteFromEnv, 'vite', warnings);
  }

  // 4) Fallback
  warnings.push(
    'No public Logto URL configured. Falling back to loopback: http://127.0.0.1:3001'
  );
  warnings.push(
    'External OAuth providers (e.g., Bluesky) typically require a public HTTPS callback. Set NGROK_LOGTO_DOMAIN (dev) or PUBLIC_LOGTO_DOMAIN (prod).'
  );
  return finalizeEndpoint('http://127.0.0.1:3001', 'fallback', warnings);
}

function finalizeEndpoint(
  endpoint: string,
  source: EndpointConfig['source'],
  warnings: string[]
): EndpointConfig {
  let normalized = endpoint;

  const serialize = (original: string, u: URL): string => {
    // Preserve whether the original URL had an explicit path separator after authority.
    // Example:
    // - "http://host:3001?x=1"  (no "/")  -> keep no "/" for exact-string expectations
    // - "http://host:3001/?x=1" (has "/") -> keep "/"
    const m = original.match(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^/?#]+([/?#]|$)/);
    const terminator = m?.[1] || '';
    const hadExplicitPathSeparator = terminator === '/';

    // Preserve explicit default ports when provided (e.g., :80, :443).
    // URL.toString() drops them; tests expect them when explicitly present.
    const authority = original.match(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/([^/?#]+)/)?.[1] || '';
    // Preserve explicit ports (including default 80/443) when user provided them.
    const explicitPortMatch = authority.includes(']') ? null : authority.match(/:(\d+)$/);
    const explicitPort = explicitPortMatch?.[1];
    const hadExplicitPort = Boolean(explicitPort);

    const proto = u.protocol;
    const host = u.hostname;
    const port = u.port || explicitPort || '';
    const pathname = u.pathname;
    const search = u.search;
    const hash = u.hash;

    const includePort =
      hadExplicitPort ||
      (port && !((proto === 'http:' && port === '80') || (proto === 'https:' && port === '443')));

    const authorityOut = includePort && port ? `${host}:${port}` : host;

    // If original did not include "/" after authority, omit the implicit "/" that URL adds.
    const pathOut = hadExplicitPathSeparator ? pathname : pathname === '/' ? '' : pathname;

    return `${proto}//${authorityOut}${pathOut}${search}${hash}`;
  };

  // Validate + normalize localhost hostname only (not substring match)
  try {
    const u = new URL(endpoint);

    if (u.hostname.toLowerCase() === 'localhost') {
      warnings.push(
        'Endpoint hostname is "localhost". Some OAuth providers reject this. Normalizing to 127.0.0.1.'
      );
      u.hostname = '127.0.0.1';

      // If someone provided https://localhost, keep scheme as-is, but warn:
      if (u.protocol === 'https:') {
        warnings.push(
          'Endpoint uses HTTPS with 127.0.0.1. Ensure your local TLS setup supports this, or use http://127.0.0.1 for local-only flows.'
        );
      }

      normalized = serialize(endpoint, u);
    } else {
      normalized = serialize(endpoint, u);
    }
  } catch {
    warnings.push(`Invalid URL format: ${endpoint}. This may cause issues.`);
  }

  return { endpoint: normalized, source, warnings };
}

/**
 * Public Logto URL used for OAuth redirect registration, connector callbacks, and Logto application config.
 * NEVER uses ENDPOINT (derived only in docker-compose.yml).
 */
export function derivePublicLogtoUrl(): string {
  return detectLogtoEndpoint().endpoint;
}

/**
 * Internal ENDPOINT for Logto container (always localhost).
 * Used for internal token validation and admin API.
 * NEVER uses ngrok or public domains to avoid circular dependencies.
 */
export function deriveLogtoInternalEndpoint(): string {
  return 'http://localhost:3001';
}

/**
 * Control-plane URL for Logto admin API calls.
 * Prefer local/internal routing to avoid ngrok offline/race conditions.
 *
 * - Host scripts: LOGTO_ADMIN_INTERNAL_URL=http://localhost:3001
 * - Container scripts: LOGTO_ADMIN_INTERNAL_URL=http://logto:3001
 */
export const LOGTO_ADMIN_INTERNAL_URL =
  process.env.LOGTO_ADMIN_INTERNAL_URL?.trim() || 'http://localhost:3001';

/**
 * Validate that public origin is non-localhost when external OAuth is enabled.
 * Warns instead of throwing, since custom domains can be registered later.
 * 
 * @param publicOrigin - The public origin URL (from database or env vars)
 * @param oauthEnabled - Whether external OAuth connectors are enabled
 */
export function validatePublicOriginForOAuth(
  publicOrigin: string,
  oauthEnabled: boolean
): void {
  if (!oauthEnabled) {
    return; // No validation needed if OAuth is disabled
  }

  try {
    const url = new URL(publicOrigin);
    const hostname = url.hostname.toLowerCase();
    
    // Check for loopback addresses
    const isLoopback = 
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '::1';

    if (isLoopback) {
      console.warn(
        '⚠️  Using localhost for OAuth callbacks. ' +
        'External providers will not work. ' +
        'Set NGROK_LOGTO_DOMAIN for external OAuth (custom domain will be registered automatically).'
      );
    }
  } catch (error: any) {
    // If URL parsing fails, warn but don't throw
    if (error instanceof TypeError) {
      console.warn(
        `⚠️  Invalid public origin URL: ${publicOrigin}. ` +
        'External OAuth may not work. Set NGROK_LOGTO_DOMAIN for external OAuth.'
      );
    }
  }
}


