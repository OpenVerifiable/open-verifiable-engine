/**
 * Shared helpers for BMFF / jpt.report spike tests.
 * Uses c2pa-rs official ES256 test credentials (same files as upstream SDK tests).
 */

import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Reader } from '@contentauth/c2pa-node';

import { C2paSigner } from '../signer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** `packages/ove-c2pa/tests/fixtures/spikes` */
const SPIKE_FIXTURE_DIR = path.join(__dirname, '../../tests/fixtures/spikes');

export const SPIKE_MP4_PATH = path.join(SPIKE_FIXTURE_DIR, 'minimal-unsigned.mp4');
export const SPIKE_MOV_PATH = path.join(SPIKE_FIXTURE_DIR, 'minimal-unsigned.mov');

/** Private key PEM + certificate chain (see c2pa-rs `sdk/tests/fixtures/certs/README.md`) */
export const SPIKE_CERT = path.join(SPIKE_FIXTURE_DIR, 'spike-test-cert.pem');
export const SPIKE_KEY = path.join(SPIKE_FIXTURE_DIR, 'spike-test-private.pk8.pem');

export const VIDEO_MP4 = 'video/mp4';
export const VIDEO_QUICKTIME = 'video/quicktime';

export function spikeCredentialsAvailable(): boolean {
  return existsSync(SPIKE_CERT) && existsSync(SPIKE_KEY);
}

export async function createSpikeSigner(): Promise<C2paSigner> {
  if (!spikeCredentialsAvailable()) {
    throw new Error(
      `Spike tests need ${SPIKE_CERT} and ${SPIKE_KEY}. Copy from c2pa-rs sdk/tests/fixtures/certs/es256.* (see spikes README).`,
    );
  }
  return C2paSigner.create({
    certificatePath: SPIKE_CERT,
    privateKeyPath: SPIKE_KEY,
    algorithm: 'es256',
    allowPlaintextForTesting: true,
  });
}

export async function loadUnsignedMp4(): Promise<Buffer> {
  return readFile(SPIKE_MP4_PATH);
}

export async function loadUnsignedMov(): Promise<Buffer> {
  return readFile(SPIKE_MOV_PATH);
}

/**
 * Read BMFF / video using c2pa-node directly. {@link C2paReader} currently
 * short-circuits non-image MIME types in the minimal build (see `index.ts`).
 */
export async function readBmffManifestStoreJson(
  buffer: Buffer,
  mimeType: string = VIDEO_MP4,
): Promise<Record<string, unknown>> {
  const reader = await Reader.fromAsset({ buffer, mimeType });
  if (!reader) {
    throw new Error('Reader.fromAsset returned null');
  }
  return reader.json() as Promise<Record<string, unknown>>;
}

export function manifestStoreHasClaims(json: Record<string, unknown>): boolean {
  const manifests = json.manifests as Record<string, unknown> | undefined;
  return !!(manifests && Object.keys(manifests).length > 0);
}
