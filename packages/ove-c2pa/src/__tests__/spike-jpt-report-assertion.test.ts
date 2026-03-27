/**
 * Spikes 3–4: jpt.report assertion acceptance + Trust Report JSON shape vs c2pa-rs.
 */

import { describe, it, expect } from 'vitest';

import { C2paReader } from '../index.js';
import { createMinimalTestImage } from './test-helpers.js';
import {
  createSpikeSigner,
  loadUnsignedMp4,
  manifestStoreHasClaims,
  readBmffManifestStoreJson,
  spikeCredentialsAvailable,
  VIDEO_MP4,
} from './spike-helpers.js';

const MINIMAL_TRUST_REPORT = {
  profile_metadata: {
    name: 'spike-profile',
    version: '0.1.0',
    date: '2026-03-26',
  },
  statements: [] as Array<Record<string, unknown>>,
};

function trustReportPayloads(): Array<{ name: string; data: typeof MINIMAL_TRUST_REPORT }> {
  return [
    { name: 'minimal', data: { ...MINIMAL_TRUST_REPORT } },
    {
      name: 'one_statement',
      data: {
        ...MINIMAL_TRUST_REPORT,
        statements: [
          {
            id: 'stmt-1',
            value: true,
            report_text: 'Example',
            title: 'Statement one',
          },
        ],
      },
    },
    {
      name: 'full_statement_fields',
      data: {
        profile_metadata: {
          name: 'newsroom-default',
          version: '1.2.3',
          date: '2026-01-15',
        },
        statements: [
          {
            id: 'integrity',
            value: false,
            report_text: 'Longer text for spike validation.',
            title: 'Integrity check',
          },
          {
            id: 'provenance',
            value: true,
            report_text: 'OK',
            title: 'Provenance',
          },
        ],
      },
    },
  ];
}

describe('spike: jpt.report assertion', () => {
  it('accepts jpt.report JSON assertion when signing video/mp4', async () => {
    if (!spikeCredentialsAvailable()) {
      console.warn('Skipping: examples PEM missing');
      return;
    }

    const signer = await createSpikeSigner();
    const unsigned = await loadUnsignedMp4();

    const out = await signer.signBuffer(unsigned, VIDEO_MP4, {
      title: 'jpt-spike',
      format: VIDEO_MP4,
      claimGenerator: 'OpenVerifiable/1.0-spike',
      assertions: [
        {
          label: 'jpt.report',
          data: MINIMAL_TRUST_REPORT,
          kind: 'Json',
        },
      ],
    });

    const json = await readBmffManifestStoreJson(out.signedAsset!, VIDEO_MP4);
    expect(manifestStoreHasClaims(json)).toBe(true);
  });

  it('accepts jpt.report on image/jpeg if MP4 path is skipped', async () => {
    if (!spikeCredentialsAvailable()) {
      console.warn('Skipping: examples PEM missing');
      return;
    }

    const signer = await createSpikeSigner();
    const jpeg = createMinimalTestImage();

    const result = await signer.signBuffer(jpeg, 'image/jpeg', {
      title: 'jpt-spike-jpeg',
      format: 'image/jpeg',
      claimGenerator: 'OpenVerifiable/1.0-spike',
      assertions: [
        {
          label: 'jpt.report',
          data: MINIMAL_TRUST_REPORT,
          kind: 'Json',
        },
      ],
    });

    expect(result.signedAsset?.length).toBeGreaterThan(0);
    const reader = new C2paReader();
    const readResult = await reader.read(result.signedAsset!, 'image/jpeg');
    expect(readResult.hasManifest).toBe(true);
  });
});

describe('spike: Trust Report JSON shape (jpt.report data)', () => {
  it.each(trustReportPayloads())(
    'accepts Trust Report payload: $name',
    async ({ data }) => {
      if (!spikeCredentialsAvailable()) {
        console.warn('Skipping: examples PEM missing');
        return;
      }

      const signer = await createSpikeSigner();
      const unsigned = await loadUnsignedMp4();

      await expect(
        signer.signBuffer(unsigned, VIDEO_MP4, {
          title: 'shape-spike',
          format: VIDEO_MP4,
          claimGenerator: 'OpenVerifiable/1.0-spike',
          assertions: [
            {
              label: 'jpt.report',
              data,
              kind: 'Json',
            },
          ],
        }),
      ).resolves.toMatchObject({ signedAsset: expect.any(Buffer) });
    },
  );
});

describe('spike: ov.trust-report fallback label', () => {
  it('signs with ov.trust-report if used as assertion label', async () => {
    if (!spikeCredentialsAvailable()) {
      console.warn('Skipping: examples PEM missing');
      return;
    }

    const signer = await createSpikeSigner();
    const jpeg = createMinimalTestImage();

    const result = await signer.signBuffer(jpeg, 'image/jpeg', {
      title: 'fallback-label',
      format: 'image/jpeg',
      claimGenerator: 'OpenVerifiable/1.0-spike',
      assertions: [
        {
          label: 'ov.trust-report',
          data: MINIMAL_TRUST_REPORT,
          kind: 'Json',
        },
      ],
    });

    expect(result.signedAsset?.length).toBeGreaterThan(0);
  });
});
