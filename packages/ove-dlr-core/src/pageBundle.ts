import { ResourceResolver } from './resolver.js';

export interface PageBundle {
  pageDid: string;
  vc: unknown;
  schema?: unknown;
  uiSchema?: unknown;
}

export async function loadPageBundle(
  pageDid: string,
  resolver: ResourceResolver,
  opts?: { rootDid?: string }
): Promise<PageBundle> {
  const { data: vc } = await resolver.resolve(`${pageDid};resource=vc-creativework-v1`);
  if (opts?.rootDid) {
    const schema = (await resolver.resolve(`${opts.rootDid};resource=PageContent@1.0`)).data;
    const uiSchema = (await resolver.resolve(`${opts.rootDid};resource=PageContent.ui@1.0`)).data;
    return { pageDid, vc, schema, uiSchema };
  }
  return { pageDid, vc };
}


