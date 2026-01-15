import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { DockerUtils } from '../src/lib/docker-utils.js';
import { join } from 'path';
import { setTimeout } from 'timers/promises';
import { createTempEnvFile } from './utils/env-file.js';

const COMPOSE_DIR = join(process.cwd());

type OidcConfig = {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
};

describe('Logto OIDC discovery metadata uses public ENDPOINT', () => {
  let docker: DockerUtils;
  const originalEnv = process.env;

  beforeAll(() => {
    docker = new DockerUtils(COMPOSE_DIR);
  });

  beforeEach(async () => {
    process.env = { ...originalEnv };
    await docker.composeDown({ volumes: true }).catch(() => {});
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('should advertise issuer/auth/token endpoints on the public domain (not localhost)', async () => {
    const domain = `open-verifiable-auth-${Date.now()}.ngrok.app`;
    const { path: envFile, cleanup } = createTempEnvFile({
      PUBLIC_LOGTO_DOMAIN: domain, // domain-only input (no scheme)
      NGROK_LOGTO_DOMAIN: '',
    });

    try {
      await docker.composeUp(['logto'], {
        detach: true,
        forceRecreate: true,
        envFile,
      });

      await setTimeout(10000);

      // We fetch via localhost (dev control plane), so we must simulate the public-facing
      // request context a reverse-proxy (ngrok/custom domain) would provide.
      const res = await fetch('http://localhost:3001/oidc/.well-known/openid-configuration', {
        headers: {
          'X-Forwarded-Host': domain,
          'X-Forwarded-Proto': 'https',
        },
      });
      expect(res.ok).toBe(true);
      const json = (await res.json()) as OidcConfig;

      expect(json.issuer).toBe(`https://${domain}/oidc`);
      expect(json.authorization_endpoint).toBe(`https://${domain}/oidc/auth`);
      expect(json.token_endpoint).toBe(`https://${domain}/oidc/token`);

      // Sanity: nothing should leak localhost
      expect(json.issuer).not.toContain('localhost');
      expect(json.authorization_endpoint).not.toContain('localhost');
      expect(json.token_endpoint).not.toContain('localhost');
    } finally {
      cleanup();
    }
  }, 60000);
});


