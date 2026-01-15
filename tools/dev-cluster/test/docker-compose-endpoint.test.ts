import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

describe('Docker Compose ENDPOINT derivation', () => {
  it('should derive Logto ENDPOINT from PUBLIC_LOGTO_DOMAIN (and not hardcode localhost)', () => {
    const composePath = join(process.cwd(), 'docker-compose.yml');
    const compose = readFileSync(composePath, 'utf-8');

    // Must reference canonical vars (domain-only inputs)
    expect(compose).toMatch(/PUBLIC_LOGTO_DOMAIN/);
    expect(compose).toMatch(/NGROK_LOGTO_DOMAIN/);

    // ENDPOINT should be derived directly from canonical vars (and force https).
    // Priority: PUBLIC_LOGTO_DOMAIN > NGROK_LOGTO_DOMAIN > localhost
    expect(compose).toMatch(
      /ENDPOINT:\s*https:\/\/\$\{PUBLIC_LOGTO_DOMAIN:-\$\{NGROK_LOGTO_DOMAIN:-localhost:3001\}\}/
    );

    // Ensure Logto ENDPOINT is not statically pinned to localhost-only
    expect(compose).not.toMatch(/ENDPOINT:\s*http:\/\/localhost:3001\s*$/m);

    // Ensure the admin console stays local
    expect(compose).toMatch(/ADMIN_ENDPOINT:\s*http:\/\/localhost:3002/);
  });

  it('should include an explicit localhost fallback for ENDPOINT', () => {
    const composePath = join(process.cwd(), 'docker-compose.yml');
    const compose = readFileSync(composePath, 'utf-8');

    // A fallback is required for local-only dev without ngrok/custom domain.
    expect(compose).toMatch(/localhost:3001/);
  });
});


