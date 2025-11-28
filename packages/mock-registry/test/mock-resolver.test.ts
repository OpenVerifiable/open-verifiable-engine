import { describe, it, expect } from 'vitest';
import { MockResolver } from '../src/index.js';
import statusList from '../src/data/StatusList@v1.json';
import slugRegistry from '../src/data/SlugRegistry@v1.json';
import pageHome from '../src/data/page-home.vc.json';
import { decodeBase64ToBitArray, isIndexSet } from '@open-verifiable/core';

describe('MockResolver', () => {
  it('resolves known DID URLs', async () => {
    const resolver = new MockResolver([
      { uri: 'did:example:root;resource=SlugRegistry@v1', data: slugRegistry },
      { uri: 'did:example:root;resource=StatusList@v1', data: statusList },
      { uri: 'did:example:page:home;resource=vc-creativework-v1', data: pageHome },
    ]);

    const reg = await resolver.resolve('did:example:root;resource=SlugRegistry@v1');
    expect((reg.data as any).version).toBe('1.0.0');

    const vc = await resolver.resolve('did:example:page:home;resource=vc-creativework-v1');
    expect((vc.data as any).credentialSubject.id).toContain('did:example:page:home');
  });

  it('parses status list (base64 → Uint8Array)', () => {
    const bits = decodeBase64ToBitArray(statusList.credentialSubject.encodedList);
    expect(bits).toBeInstanceOf(Uint8Array);
    expect(bits.length).toBeGreaterThan(0);
    // encoded "AQ==" => 0x01 => only last bit set (LSB). Our isIndexSet uses MSB-first.
    expect(isIndexSet(bits, 0)).toBe(false);
    expect(isIndexSet(bits, 7)).toBe(true);
  });
});


