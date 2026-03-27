import { unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import type { SignVideoInput, ValidateManifestInput } from './tool-contracts.js';

const DEFAULT_ENGINE = process.env.OVE_ENGINE_URL ?? 'http://127.0.0.1:3000';

export class EngineHttpClient {
  constructor(
    private readonly baseUrl: string = DEFAULT_ENGINE,
    private readonly apiKey?: string,
  ) {}

  private headers(): Record<string, string> {
    const h: Record<string, string> = {};
    if (this.apiKey) {
      h['X-OVE-Api-Key'] = this.apiKey;
    }
    return h;
  }

  async checkHealth(): Promise<unknown> {
    const r = await fetch(new URL('/health', this.baseUrl), {
      headers: this.headers(),
    });
    if (!r.ok) {
      throw new Error(`health ${r.status}`);
    }
    return r.json();
  }

  async checkHealthDeep(): Promise<unknown> {
    const r = await fetch(new URL('/health/deep', this.baseUrl), {
      headers: this.headers(),
    });
    if (!r.ok) {
      throw new Error(`health/deep ${r.status}`);
    }
    return r.json();
  }

  async signVideo(input: SignVideoInput): Promise<{
    signedBuffer: Buffer;
    manifestSha256: string;
    mimeType: string;
  }> {
    const videoRes = await fetch(input.videoUrl);
    if (!videoRes.ok) {
      throw new Error(`Failed to download video: ${videoRes.status}`);
    }
    const buf = Buffer.from(await videoRes.arrayBuffer());
    const mime =
      videoRes.headers.get('content-type')?.split(';')[0]?.trim() ??
      'video/mp4';

    const fd = new FormData();
    fd.append('file', new Blob([buf], { type: mime }), 'video.bin');
    if (input.trustReport) {
      fd.append('trustReport', JSON.stringify(input.trustReport));
    }

    const signUrl = new URL('/v1/sign', this.baseUrl);
    const r = await fetch(signUrl, {
      method: 'POST',
      headers: this.headers(),
      body: fd,
    });
    if (!r.ok) {
      const t = await r.text();
      throw new Error(`sign failed ${r.status}: ${t}`);
    }
    const signed = Buffer.from(await r.arrayBuffer());
    const mh = r.headers.get('x-ove-manifest-sha256');
    if (!mh) {
      throw new Error('Engine response missing X-OVE-Manifest-SHA256 header');
    }
    return { signedBuffer: signed, manifestSha256: mh, mimeType: mime };
  }

  async validateManifest(
    input: ValidateManifestInput,
  ): Promise<{ hasManifest: boolean }> {
    const buf = Buffer.from(input.signedAssetBase64, 'base64');
    const fd = new FormData();
    fd.append('file', new Blob([buf], { type: input.mimeType }), 'asset.bin');
    const r = await fetch(new URL('/v1/validate', this.baseUrl), {
      method: 'POST',
      headers: this.headers(),
      body: fd,
    });
    if (!r.ok) {
      const t = await r.text();
      throw new Error(`validate failed ${r.status}: ${t}`);
    }
    const j = (await r.json()) as { hasManifest?: boolean };
    return { hasManifest: !!j.hasManifest };
  }
}

export async function writeTempSignedFile(
  buffer: Buffer,
  ext: string,
): Promise<{ path: string; cleanup: () => Promise<void> }> {
  const p = path.join(tmpdir(), `ove-mcp-${Date.now()}${ext}`);
  await writeFile(p, buffer);
  const ttl = setTimeout(() => {
    unlink(p).catch(() => {});
  }, 30 * 60 * 1000);
  return {
    path: p,
    cleanup: async () => {
      clearTimeout(ttl);
      await unlink(p).catch(() => {});
    },
  };
}
