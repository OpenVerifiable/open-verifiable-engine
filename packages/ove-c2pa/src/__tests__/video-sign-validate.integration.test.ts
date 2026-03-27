/**
 * Video sign + validate integration (MP4 + QuickTime) and Trust Report roundtrip.
 */

import { existsSync } from 'node:fs';

import { describe, it, expect } from 'vitest';

import { C2paReader } from '../index.js';
import {
  createSpikeSigner,
  loadUnsignedMp4,
  loadUnsignedMov,
  spikeCredentialsAvailable,
  SPIKE_MOV_PATH,
  VIDEO_MP4,
  VIDEO_QUICKTIME,
} from './spike-helpers.js';

const MINIMAL_TRUST = {
  profile_metadata: { name: 'integration', version: '1.0.0', date: '2026-03-26' },
  statements: [] as Array<Record<string, unknown>>,
};

describe('video sign + validate integration', () => {
  it('signs MP4 and C2paReader reads manifest', async () => {
    if (!spikeCredentialsAvailable()) return;

    const unsigned = await loadUnsignedMp4();
    const signer = await createSpikeSigner();
    const out = await signer.signBuffer(unsigned, VIDEO_MP4, {
      title: 'video-int-mp4',
      format: VIDEO_MP4,
      claimGenerator: 'OpenVerifiable/1.0-test',
      vendor: 'openverifiable',
    });

    const reader = new C2paReader();
    const result = await reader.read(out.signedAsset!, VIDEO_MP4);
    expect(result.hasManifest).toBe(true);
    // BMFF hash assertion shape may not populate c2paHash in all builds
  });

  it('signs MOV and C2paReader reads manifest', async () => {
    if (!spikeCredentialsAvailable()) return;
    if (!existsSync(SPIKE_MOV_PATH)) return;

    const unsigned = await loadUnsignedMov();
    const signer = await createSpikeSigner();
    const out = await signer.signBuffer(unsigned, VIDEO_QUICKTIME, {
      title: 'video-int-mov',
      format: VIDEO_QUICKTIME,
      claimGenerator: 'OpenVerifiable/1.0-test',
      vendor: 'openverifiable',
    });

    const reader = new C2paReader();
    const result = await reader.read(out.signedAsset!, VIDEO_QUICKTIME);
    expect(result.hasManifest).toBe(true);
  });

  it('embeds Trust Report (jpt.report) and reads back on MP4', async () => {
    if (!spikeCredentialsAvailable()) return;

    const unsigned = await loadUnsignedMp4();
    const signer = await createSpikeSigner();
    const out = await signer.signBuffer(unsigned, VIDEO_MP4, {
      title: 'video-trust',
      format: VIDEO_MP4,
      claimGenerator: 'OpenVerifiable/1.0-test',
      trustReport: MINIMAL_TRUST,
    });

    const reader = new C2paReader();
    const read = await reader.read(out.signedAsset!, VIDEO_MP4);
    expect(read.hasManifest).toBe(true);
    const store = read.activeClaim as { assertions?: Array<{ label?: string; data?: unknown }> } | undefined;
    const fromActive = store?.assertions?.find((a) => a.label === 'jpt.report');
    expect(fromActive?.data).toBeDefined();
  });

  it('rejects unsupported video format at format-support layer', async () => {
    const { getFormatSupport } = await import('../format-support.js');
    const r = getFormatSupport('video/webm');
    expect(r.librarySupported).toBe(false);
    expect(r.status).toBe('unsupported');
  });
});
