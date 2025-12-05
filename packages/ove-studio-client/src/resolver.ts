export interface ResolvedResource<T = unknown> {
  data: T | Uint8Array;
  contentType?: string;
}

export interface ResourceResolver {
  resolve(didResourceUri: string): Promise<ResolvedResource>;
}

export function getResourceParam(uri: string): string | undefined {
  const parts = uri.split(';');
  for (const part of parts.slice(1)) {
    const [key, value] = part.split('=');
    if (key === 'resource') return value;
  }
  return undefined;
}


