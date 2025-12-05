import { ResourceResolver } from './resolver.js';

export interface SlugRegistryEntryResource {
  id: string;
  type: string;
}

export interface SlugRegistryEntry {
  slug: string;
  pageDid: string;
  resources: SlugRegistryEntryResource[];
  canonical?: boolean;
  updatedAt?: string;
}

export interface SlugRegistry {
  version: string;
  entries: SlugRegistryEntry[];
}

export async function loadSlugRegistry(
  rootDid: string,
  resolver: ResourceResolver
): Promise<SlugRegistry> {
  const { data } = await resolver.resolve(`${rootDid};resource=SlugRegistry@v1`);
  return data as SlugRegistry;
}


