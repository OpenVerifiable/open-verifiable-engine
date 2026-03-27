/**
 * Spike 2: BMFF sign — embed a new manifest into unsigned MP4; read-back shows manifest.
 */

import { describe, it, expect } from 'vitest';

import {
  createSpikeSigner,
  loadUnsignedMp4,
  manifestStoreHasClaims,
  readBmffManifestStoreJson,
  spikeCredentialsAvailable,
  VIDEO_MP4,
} from './spike-helpers.js';

describe('spike: BMFF sign (video/mp4)', () => {
  it('signs unsigned MP4 and read-back has manifest', async () => {
    if (!spikeCredentialsAvailable()) {
      console.warn('Skipping: examples/certificate.pem or private_key.pk8.pem missing');
      return;
    }

    const unsigned = await loadUnsignedMp4();
    expect(unsigned.length).toBeGreaterThan(100);

    const signer = await createSpikeSigner();
    const result = await signer.signBuffer(unsigned, VIDEO_MP4, {
      title: 'spike-bmff-sign',
      format: VIDEO_MP4,
      claimGenerator: 'OpenVerifiable/1.0-spike',
      vendor: 'openverifiable',
    });

    expect(result.signedAsset).toBeDefined();
    expect(result.signedAsset!.length).toBeGreaterThan(unsigned.length);
    expect(result.manifestBytes.length).toBeGreaterThan(0);
    expect(result.assetHash).toMatch(/^[a-f0-9]{64}$/);

    const json = await readBmffManifestStoreJson(result.signedAsset!, VIDEO_MP4);
    expect(manifestStoreHasClaims(json)).toBe(true);
  });
});
