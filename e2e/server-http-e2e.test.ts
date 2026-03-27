/**
 * Fastify inject E2E: /v1/sign + /v1/validate with BMFF fixture (requires examples/*.pem, built @ove/c2pa).
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { FastifyInstance } from 'fastify';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

const MP4 = join(
  root,
  'packages/ove-c2pa/tests/fixtures/spikes/minimal-unsigned.mp4',
);

const SKIP_HTTP_E2E =
  !existsSync(join(root, 'examples/certificate.pem')) ||
  !existsSync(join(root, 'examples/private_key.pk8.pem')) ||
  !existsSync(MP4);

describe.skipIf(SKIP_HTTP_E2E)('engine HTTP sign + validate (video/mp4)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    process.env.AUTH_DISABLED = 'true';
    const { createEngineServer } = await import('../src/server-app.js');
    app = await createEngineServer();
  }, 120_000);

  afterAll(async () => {
    await app.close();
  });

  it('multipart sign returns 200 and validate returns hasManifest', async () => {
    const mp4 = readFileSync(MP4);
    const boundary = '----testboundary';
    const body = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="t.mp4"\r\nContent-Type: video/mp4\r\n\r\n`,
      ),
      mp4,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);

    const signRes = await app.inject({
      method: 'POST',
      url: '/v1/sign',
      payload: body,
      headers: {
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
    });

    if (signRes.statusCode !== 200) {
      const j = signRes.json() as { error?: { message?: string } };
      if (
        signRes.statusCode === 500 &&
        (j.error?.message?.includes('certificate was not valid') ?? false)
      ) {
        console.warn(
          '⏭️  Skipping: example certificate not valid at signing time (renew conformance certs)',
        );
        return;
      }
    }
    expect(signRes.statusCode).toBe(200);
    expect(signRes.headers['x-ove-manifest-sha256']).toBeTruthy();
    const signed = signRes.rawPayload as Buffer;
    expect(signed.length).toBeGreaterThan(mp4.length);

    const boundary2 = '----boundary2';
    const body2 = Buffer.concat([
      Buffer.from(
        `--${boundary2}\r\nContent-Disposition: form-data; name="file"; filename="s.mp4"\r\nContent-Type: video/mp4\r\n\r\n`,
      ),
      signed,
      Buffer.from(`\r\n--${boundary2}--\r\n`),
    ]);

    const valRes = await app.inject({
      method: 'POST',
      url: '/v1/validate',
      payload: body2,
      headers: {
        'content-type': `multipart/form-data; boundary=${boundary2}`,
      },
    });

    expect(valRes.statusCode).toBe(200);
    const j = valRes.json() as { hasManifest?: boolean };
    expect(j.hasManifest).toBe(true);
  });
});
