/**
 * Spike: QuickTime (video/quicktime) — sign unsigned MOV; read-back shows manifest.
 */

import { existsSync } from 'node:fs';

import { describe, it, expect } from 'vitest';

import {
  createSpikeSigner,
  loadUnsignedMov,
  manifestStoreHasClaims,
  readBmffManifestStoreJson,
  spikeCredentialsAvailable,
  SPIKE_MOV_PATH,
  VIDEO_QUICKTIME,
} from './spike-helpers.js';

describe('spike: BMFF sign (video/quicktime)', () => {
  it('signs unsigned MOV and read-back has manifest', async () => {
    if (!spikeCredentialsAvailable()) {
      console.warn('Skipping: spike PEM credentials missing');
      return;
    }
    if (!existsSync(SPIKE_MOV_PATH)) {
      console.warn(`Skipping: fixture missing ${SPIKE_MOV_PATH}`);
      return;
    }

    const unsigned = await loadUnsignedMov();
    expect(unsigned.length).toBeGreaterThan(100);

    const signer = await createSpikeSigner();
    const result = await signer.signBuffer(unsigned, VIDEO_QUICKTIME, {
      title: 'spike-quicktime-sign',
      format: VIDEO_QUICKTIME,
      claimGenerator: 'OpenVerifiable/1.0-spike',
      vendor: 'openverifiable',
    });

    expect(result.signedAsset).toBeDefined();
    expect(result.signedAsset!.length).toBeGreaterThan(unsigned.length);
    expect(result.manifestBytes.length).toBeGreaterThan(0);
    expect(result.assetHash).toMatch(/^[a-f0-9]{64}$/);

    const json = await readBmffManifestStoreJson(result.signedAsset!, VIDEO_QUICKTIME);
    expect(manifestStoreHasClaims(json)).toBe(true);
  });
});
