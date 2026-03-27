/**
 * Spike 1: BMFF read — C2paReader can read a C2PA manifest from a signed MP4 buffer.
 */

import { describe, it, expect, beforeAll } from 'vitest';

import {
  createSpikeSigner,
  loadUnsignedMp4,
  manifestStoreHasClaims,
  readBmffManifestStoreJson,
  spikeCredentialsAvailable,
  VIDEO_MP4,
} from './spike-helpers.js';

describe('spike: BMFF read (video/mp4)', () => {
  let signedMp4: Buffer;

  beforeAll(async () => {
    if (!spikeCredentialsAvailable()) {
      return;
    }
    const signer = await createSpikeSigner();
    const unsigned = await loadUnsignedMp4();
    const result = await signer.signBuffer(unsigned, VIDEO_MP4, {
      title: 'spike-bmff-read',
      format: VIDEO_MP4,
      claimGenerator: 'OpenVerifiable/1.0-spike',
      vendor: 'openverifiable',
    });
    if (!result.signedAsset?.length) {
      throw new Error('Spike setup failed: signBuffer did not return signedAsset');
    }
    signedMp4 = result.signedAsset;
  });

  it('reads manifest from signed MP4 with video/mp4 MIME (c2pa-node Reader)', async () => {
    if (!spikeCredentialsAvailable()) {
      console.warn('Skipping: spike ES256 credentials missing');
      return;
    }
    const json = await readBmffManifestStoreJson(signedMp4, VIDEO_MP4);
    expect(manifestStoreHasClaims(json)).toBe(true);
  });
});
