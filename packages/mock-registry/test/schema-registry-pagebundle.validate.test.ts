import { describe, it, expect } from 'vitest';
import Ajv from 'ajv';
import { MockResolver } from '../src/index.js';
import slugRegistry from '../src/data/SlugRegistry@v1.json';
import schemasIndex from '../src/data/SchemasIndex@v1.json';
import pageSchemaReg from '../src/data/page-schema-registry.vc.json';
import pageSchema from '../src/data/PageContent@1.0.schema.json';
import pageUi from '../src/data/PageContent.ui@1.0.json';
import { loadPageBundle } from '@open-verifiable/core';

describe('Schema Registry page validates against PageContent', () => {
  it('validates expected sections', async () => {
    const resolver = new MockResolver([
      { uri: 'did:example:root;resource=SlugRegistry@v1', data: slugRegistry },
      { uri: 'did:example:root;resource=SchemasIndex@v1', data: schemasIndex },
      { uri: 'did:example:root;resource=PageContent@1.0', data: pageSchema },
      { uri: 'did:example:root;resource=PageContent.ui@1.0', data: pageUi },
      { uri: 'did:example:page:schema;resource=vc-creativework-v1', data: pageSchemaReg }
    ]);

    const bundle = await loadPageBundle('did:example:page:schema', resolver, { rootDid: 'did:example:root' });
    const content = (bundle.vc as any)?.credentialSubject?.content;

    const ajv = new Ajv({ allErrors: true, strict: false });
    const validate = ajv.compile(bundle.schema as any);
    const valid = validate(content);
    if (!valid) {
      // eslint-disable-next-line no-console
      console.error(validate.errors?.[0]);
    }
    expect(valid).toBe(true);

    const kinds = new Set((content.sections as any[]).map(s => s.kind));
    expect(kinds.has('hero')).toBe(true);
    expect(kinds.has('featuresGrid')).toBe(true);
    expect(kinds.has('accordion')).toBe(true);
    expect(kinds.has('codeSteps')).toBe(true);
    expect(kinds.has('chipsPanel')).toBe(true);
    expect(kinds.has('cta')).toBe(true);
  });
});
