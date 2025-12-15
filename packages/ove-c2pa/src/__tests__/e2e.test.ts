import { beforeAll, describe, expect, it, vi } from 'vitest';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Reader } from '@contentauth/c2pa-node';

vi.mock('@ove/studio-client', () => {
  class MockStudioClient {
    anchorProof = vi.fn().mockResolvedValue({
      dlrId: 'mock-dlr-id',
      txHash: 'mock-tx-hash',
    });
  }
  return {
    CheqdStudioClient: MockStudioClient,
  };
});

import {
  AssetProcessor,
  CheqdAnchorService,
  type ManifestBuilderInput,
} from '../index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_CANDIDATES = [
  path.resolve(__dirname, '../../tests/fixtures/CA.jpg'),
  path.resolve(
    __dirname,
    '../../../../../ContentAuth/c2pa-node-v2/tests/fixtures/CA.jpg',
  ),
  path.resolve(
    __dirname,
    '../../../../../ContentAuth/example-assets/images/cloudscape-ACA-Cr.jpeg',
  ),
];
const FALLBACK_IMAGE_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGNgYAAAAAMAAWgmWQ0AAAAASUVORK5CYII=';
const FALLBACK_MIME = 'image/png';

let fixtureBuffer: Buffer;
let fixtureMime: string;

beforeAll(async () => {
  for (const candidate of FIXTURE_CANDIDATES) {
    if (existsSync(candidate)) {
      console.log(`Using fixture: ${candidate}`);
      fixtureBuffer = await readFile(candidate);
      fixtureMime = 'image/jpeg';
      return;
    }
  }

  console.log('Using fallback image fixture');
  fixtureBuffer = Buffer.from(FALLBACK_IMAGE_BASE64, 'base64');
  fixtureMime = FALLBACK_MIME;
});

describe('Minimal C2PA signing workflow', () => {
  it('signs an asset with identity, metadata, and PoU assertions', async () => {
    const manifestOptions: ManifestBuilderInput = {
      creativeWork: {
        title: 'Test Creative Work',
        description: 'Integration test asset',
        creator: 'OVE Test Suite',
        contentUrl: 'https://example.com/assets/test.jpg',
      },
      identityAssertion: {
        issuer: 'did:cheqd:testnet:issuer123',
        subjectId: 'did:cheqd:testnet:subject123',
        validFrom: new Date('2024-01-01T00:00:00Z').toISOString(),
        verifiedIdentities: [
          {
            type: 'cawg.social_media',
            username: '@ove-test',
            uri: 'https://social.example/@ove-test',
            verifiedAt: new Date('2024-01-02T00:00:00Z').toISOString(),
            provider: {
              id: 'https://social.example',
              name: 'Social Example',
            },
          },
        ],
        signatureType: 'cawg.identity_claims_aggregation',
        role: 'cawg.creator',
      },
      metadataAssertion: {
        metadata: {
          '@type': 'CreativeWork',
          'schema:genre': 'news',
          'schema:keywords': ['ove', 'c2pa'],
        },
      },
      originVaultProofOfUpload: {
        contentId: 'urn:ove:test:asset',
        hashPropertyId: 'sha256',
        uploadDate: new Date('2024-01-03T00:00:00Z').toISOString(),
        contentUrl: 'https://storage.example/test.jpg',
        encodingFormat: fixtureMime || 'image/jpeg',
        name: 'Test Upload',
      },
    };

    const result = await AssetProcessor.signAsset({
      asset: { buffer: fixtureBuffer, mimeType: fixtureMime },
      manifestOptions,
    });

    expect(result.assetHash).toMatch(/^[a-f0-9]{64}$/);
    expect(result.manifestBytes.length).toBeGreaterThan(0);
    expect(result.signedAsset.length).toBeGreaterThan(fixtureBuffer.length);

    const reader = await Reader.fromAsset({
      buffer: result.signedAsset,
      mimeType: fixtureMime,
    });
    if (!reader) {
      throw new Error('Failed to create reader');
    }
    const manifest = reader.getActive() as {
      assertions?: Array<{ label: string }>;
    };

    const labels = manifest.assertions?.map((a) => a.label) ?? [];
    expect(labels).toContain('stds.schema-org.CreativeWork');
    expect(labels).toContain('cawg.identity');
    expect(labels).toContain('cawg.metadata');
    expect(labels).toContain('org.openverifiable.assertion');
    expect(labels).toContain('c2pa.hash.data');
  });

  it('anchors a manifest hash via Cheqd Anchor Service', async () => {
    const anchorService = new CheqdAnchorService({
      baseUrl: 'https://studio.example',
    });

    const result = await anchorService.anchor({
      assetHash: 'abc123',
      issuerDid: 'did:cheqd:testnet:issuer123',
    });

    expect(result.dlrId).toBe('mock-dlr-id');
    expect(result.txHash).toBe('mock-tx-hash');
  });
});
