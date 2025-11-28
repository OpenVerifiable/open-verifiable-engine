import { describe, it, expect } from 'vitest';
import Ajv from 'ajv';
import { MockResolver } from '../src/index.js';
import slugRegistry from '../src/data/SlugRegistry@v1.json';
import schemasIndex from '../src/data/SchemasIndex@v1.json';
import pageHome from '../src/data/page-home.vc.json';
import pageSchema from '../src/data/PageContent@1.0.schema.json';
import pageUi from '../src/data/PageContent.ui@1.0.json';
import { loadPageBundle } from '@open-verifiable/core';

describe('Home page bundle via schema-driven VC', () => {
  it('loads VC + schema/ui and validates content', async () => {
    const resolver = new MockResolver([
      { uri: 'did:example:root;resource=SlugRegistry@v1', data: slugRegistry },
      { uri: 'did:example:root;resource=SchemasIndex@v1', data: schemasIndex },
      { uri: 'did:example:root;resource=PageContent@1.0', data: pageSchema },
      { uri: 'did:example:root;resource=PageContent.ui@1.0', data: pageUi },
      { uri: 'did:example:page:home;resource=vc-creativework-v1', data: pageHome }
    ]);

    const bundle = await loadPageBundle('did:example:page:home', resolver, { rootDid: 'did:example:root' });
    expect(bundle.vc).toBeTruthy();
    expect(bundle.schema).toBeTruthy();
    expect(bundle.uiSchema).toBeTruthy();

    const content = (bundle.vc as any)?.credentialSubject?.content;
    expect(content).toBeTruthy();

    const ajv = new Ajv({ allErrors: true, strict: false });
    const validate = ajv.compile(bundle.schema as any);
    const valid = validate(content);
    if (!valid) {
      // Print first error to help debug
      // eslint-disable-next-line no-console
      console.error(validate.errors?.[0]);
    }
    expect(valid).toBe(true);

    // Check critical sections exist
    const kinds = new Set((content.sections as any[]).map(s => s.kind));
    expect(kinds.has('hero')).toBe(true);
    expect(kinds.has('stats')).toBe(true);
    expect(kinds.has('cardsGrid')).toBe(true);
  });
});


