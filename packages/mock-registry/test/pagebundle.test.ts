import { describe, it, expect } from 'vitest';
import { MockResolver } from '../src/index.js';
import slugRegistry from '../src/data/SlugRegistry@v1.json';
import schemasIndex from '../src/data/SchemasIndex@v1.json';
import pageHome from '../src/data/page-home.vc.json';
import { loadSlugRegistry, loadPageBundle } from '@open-verifiable/core';

describe('PageBundle loading', () => {
  it('loads a page bundle for home', async () => {
    const resolver = new MockResolver([
      { uri: 'did:example:root;resource=SlugRegistry@v1', data: slugRegistry },
      { uri: 'did:example:root;resource=SchemasIndex@v1', data: schemasIndex },
      { uri: 'did:example:page:home;resource=vc-creativework-v1', data: pageHome }
    ]);

    const reg = await loadSlugRegistry('did:example:root', resolver);
    const home = reg.entries.find(e => e.slug === 'home');
    expect(home).toBeTruthy();
    const bundle = await loadPageBundle(home!.pageDid, resolver);
    expect((bundle.vc as any).credentialSubject.id).toBe('did:example:page:home');
  });
});


