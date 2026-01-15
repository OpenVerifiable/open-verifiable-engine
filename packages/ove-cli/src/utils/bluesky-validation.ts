export interface BlueskyConfigValidation {
  isValid: boolean;
  issues: string[];
  corrections: Map<string, string>;
}

/**
 * Validate Bluesky-related configuration and propose corrections.
 *
 * This is intentionally conservative: it does not mutate the input map,
 * it only returns a list of issues and a map of corrected values that
 * the caller may choose to apply.
 */
export function validateBlueskyConfig(
  sharedValues: Map<string, string>,
  publicEndpoint: string
): BlueskyConfigValidation {
  const issues: string[] = [];
  const corrections = new Map<string, string>();

  const clientId = sharedValues.get('BLUESKY_CLIENT_ID') ?? undefined;
  const clientMetadataUri =
    sharedValues.get('BLUESKY_CLIENT_METADATA_URI') ?? undefined;
  const jwksUri = sharedValues.get('BLUESKY_JWKS_URI') ?? undefined;
  const tokenAuthMethod =
    sharedValues.get('BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD') ?? undefined;

  const metadataDefault = `${publicEndpoint}/.well-known/oauth-client-metadata.json`;
  const jwksDefault = `${publicEndpoint}/.well-known/jwks.json`;

  // Rule 1: BLUESKY_CLIENT_ID should point to JSON client metadata, not /client-id
  if (clientId && clientId.endsWith('/client-id')) {
    issues.push(
      'BLUESKY_CLIENT_ID points to text endpoint instead of JSON metadata'
    );
    const correctValue = clientMetadataUri ?? metadataDefault;
    corrections.set('BLUESKY_CLIENT_ID', correctValue);
  }

  // Rule 2: BLUESKY_CLIENT_ID should match BLUESKY_CLIENT_METADATA_URI when both are set
  if (clientId && clientMetadataUri && clientId !== clientMetadataUri) {
    issues.push('BLUESKY_CLIENT_ID and BLUESKY_CLIENT_METADATA_URI mismatch');
    corrections.set('BLUESKY_CLIENT_ID', clientMetadataUri);
  }

  // Rule 3: BLUESKY_JWKS_URI is required for private_key_jwt
  if (tokenAuthMethod === 'private_key_jwt' && !jwksUri) {
    issues.push('BLUESKY_JWKS_URI missing (required for private_key_jwt)');
    corrections.set('BLUESKY_JWKS_URI', jwksDefault);
  }

  // Rule 4: All Bluesky URLs should live under the same publicEndpoint origin
  const expectedOrigin = safeOrigin(publicEndpoint);
  const urlEntries: Array<[string, string | undefined]> = [
    ['BLUESKY_CLIENT_ID', clientId],
    ['BLUESKY_CLIENT_METADATA_URI', clientMetadataUri],
    ['BLUESKY_JWKS_URI', jwksUri],
  ];

  for (const [key, value] of urlEntries) {
    if (!value) continue;
    const valueOrigin = safeOrigin(value);
    if (!valueOrigin) continue;

    if (expectedOrigin && valueOrigin !== expectedOrigin) {
      issues.push(
        `${key} domain mismatch (expected ${expectedOrigin}, got ${valueOrigin})`
      );

      // Preserve the path component but move it under the expected origin
      const corrected = rewriteOrigin(value, expectedOrigin);
      if (corrected) {
        corrections.set(key, corrected);
      }
    }
  }

  return {
    isValid: issues.length === 0,
    issues,
    corrections,
  };
}

function safeOrigin(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

function rewriteOrigin(url: string, newOrigin: string): string | null {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname + parsed.search + parsed.hash;
    return `${newOrigin}${path}`;
  } catch {
    return null;
  }
}

















