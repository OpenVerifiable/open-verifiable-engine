/**
 * Endpoint/Compose architecture tests (regression suite)
 *
 * Verifies that:
 * - Logto container ENDPOINT is derived from canonical domain vars (PUBLIC_LOGTO_DOMAIN, NGROK_LOGTO_DOMAIN)
 * - ADMIN_ENDPOINT remains localhost for local admin access
 *
 * Note: We no longer rely on a "custom domain registration" workaround.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const composeFile = join(__dirname, '../docker-compose.yml');

describe('Custom Domain Registration', () => {
  describe('docker-compose.yml configuration', () => {
    it('should derive ENDPOINT from canonical domain vars', () => {
      const composeContent = readFileSync(composeFile, 'utf-8');
      expect(composeContent).toContain(
        'ENDPOINT: https://${PUBLIC_LOGTO_DOMAIN:-${NGROK_LOGTO_DOMAIN:-localhost:3001}}'
      );
    });

    it('should have hardcoded localhost for ADMIN_ENDPOINT', () => {
      const composeContent = readFileSync(composeFile, 'utf-8');
      expect(composeContent).toContain('ADMIN_ENDPOINT: http://localhost:3002');
    });
  });

  describe('init-logto.sh changes', () => {
    it('should not update systems table endpoint', () => {
      const initLogtoScript = join(__dirname, '../scripts/init-logto.sh');
      const scriptContent = readFileSync(initLogtoScript, 'utf-8');
      
      // Should NOT contain the old systems table update
      expect(scriptContent).not.toContain('INSERT INTO systems (key, value)');
      expect(scriptContent).not.toContain("VALUES ('oidc', jsonb_set");
    });
  });
});



