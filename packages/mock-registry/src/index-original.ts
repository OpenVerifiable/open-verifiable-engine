// Original mock registry implementation backed up
// This preserves the original structure while we implement the new multi-industry version

import { ResourceResolver, ResolvedResource } from '@ove/studio-client';
import logo from './logo.png';

// Import theme data
import themeDefaultLight from './data/theme-default-light.vc.json' with { type: 'json' };
import themeCorporateBlue from './data/theme-corporate-blue.vc.json' with { type: 'json' };
import themeDarkModern from './data/theme-dark-modern.vc.json' with { type: 'json' };
import themeForestGreen from './data/theme-forest-green.vc.json' with { type: 'json' };
import themeOceanDeep from './data/theme-ocean-deep.vc.json' with { type: 'json' };
import themeSunsetWarm from './data/theme-sunset-warm.vc.json' with { type: 'json' };

// Import modular theme data
import themeSunsetWarmModular from './data/theme-sunset-warm-modular.vc.json' with { type: 'json' };

// Import component registry theme
import componentRegistryTheme from './data/component-registry-theme.vc.json' with { type: 'json' };

// Import configuration data
import typographySunsetWarm from './data/typography-sunset-warm.vc.json' with { type: 'json' };
import navigationSunsetWarm from './data/navigation-sunset-warm.vc.json' with { type: 'json' };
import colorPaletteSunsetWarm from './data/color-palette-sunset-warm.vc.json' with { type: 'json' };

// Import self-verification credentials
import openverifiableWebappCredential from './data/openverifiable-webapp-credential.json' with { type: 'json' };
import openverifiableSnapshotCredential from './data/openverifiable-snapshot-credential.json' with { type: 'json' };

export interface ResolverMetadata {
  name: string;
  type: 'mock' | 'http' | 'ipfs' | 'cheqd' | 'custom';
  description: string;
  capabilities: string[];
  supportedMethods: string[];
  version: string;
  endpoints?: string[];
}

export class OriginalMockResolver implements ResourceResolver {
  private uriToResource: Map<string, ResolvedResource>;
  public readonly metadata: ResolverMetadata;

  constructor(entries: Array<{ uri: string; data: unknown; contentType?: string }>, metadata?: Partial<ResolverMetadata>) {
    this.uriToResource = new Map(
      entries.map(e => [e.uri, { data: e.data as unknown, contentType: e.contentType }])
    );
    
    this.metadata = {
      name: 'Original Mock Registry Resolver',
      type: 'mock',
      description: 'Original development resolver that serves mock data for themes, assets, and DID documents',
      capabilities: ['theme-resolution', 'asset-resolution', 'did-resolution', 'credential-resolution'],
      supportedMethods: ['cheqd:testnet', 'cheqd:mainnet'],
      version: '1.0.0',
      ...metadata
    };
  }

  async resolve(didResourceUri: string): Promise<ResolvedResource> {
    const found = this.uriToResource.get(didResourceUri);
    if (!found) throw new Error(`OriginalMockResolver: not found ${didResourceUri}`);
    return found;
  }

  getAvailableResources(): Array<{ uri: string; contentType?: string; type: string }> {
    return Array.from(this.uriToResource.entries()).map(([uri, resource]) => ({
      uri,
      contentType: resource.contentType,
      type: this.getResourceType(uri, resource.data)
    }));
  }

  private getResourceType(uri: string, data: any): string {
    if (uri.includes('theme-registry')) return 'Theme';
    if (uri.includes('asset-registry')) return 'Asset';
    if (uri.includes('did:')) return 'DID Document';
    if (data && typeof data === 'object') {
      if (data['@context'] && data.type?.includes('VerifiableCredential')) return 'VerifiableCredential';
      if (data['@context'] && data.didDocument) return 'DID Resolution Result';
    }
    return 'Unknown';
  }
}

// Create the original default mock resolver
export const createOriginalMockResolver = (): OriginalMockResolver => {
  return new OriginalMockResolver([
    // Theme data
    {
      uri: 'did:cheqd:testnet:theme-registry#default-light',
      data: themeDefaultLight,
      contentType: 'application/json'
    },
    {
      uri: 'did:cheqd:testnet:theme-registry#corporate-blue',
      data: themeCorporateBlue,
      contentType: 'application/json'
    },
    {
      uri: 'did:cheqd:testnet:theme-registry#dark-modern',
      data: themeDarkModern,
      contentType: 'application/json'
    },
    {
      uri: 'did:cheqd:testnet:theme-registry#forest-green',
      data: themeForestGreen,
      contentType: 'application/json'
    },
    {
      uri: 'did:cheqd:testnet:theme-registry#ocean-deep',
      data: themeOceanDeep,
      contentType: 'application/json'
    },
    {
      uri: 'did:cheqd:testnet:theme-registry#sunset-warm',
      data: themeSunsetWarm,
      contentType: 'application/json'
    },
    {
      uri: 'did:cheqd:testnet:theme-registry#sunset-warm-modular',
      data: themeSunsetWarmModular,
      contentType: 'application/json'
    },
    {
      uri: 'did:cheqd:testnet:component-registry#material-ui-enhanced',
      data: componentRegistryTheme,
      contentType: 'application/json'
    },
    // Configuration data
    {
      uri: 'did:cheqd:testnet:typography-registry#sunset-warm',
      data: typographySunsetWarm,
      contentType: 'application/json'
    },
    {
      uri: 'did:cheqd:testnet:navigation-registry#sunset-warm',
      data: navigationSunsetWarm,
      contentType: 'application/json'
    },
    {
      uri: 'did:cheqd:testnet:color-registry#sunset-warm',
      data: colorPaletteSunsetWarm,
      contentType: 'application/json'
    },
    {
      uri: 'did:cheqd:testnet:asset-registry#openverifiable-logo',
      data: logo,
      contentType: 'image/png'
    },
    // Self-verification credentials
    {
      uri: 'did:web:openverifiable.org#webapp-credential',
      data: openverifiableWebappCredential,
      contentType: 'application/json'
    },
    {
      uri: 'did:web:openverifiable.org#snapshot-credential',
      data: openverifiableSnapshotCredential,
      contentType: 'application/json'
    }
  ], {
    name: 'Original OpenVerifiable Mock Registry',
    description: 'Original development resolver serving themes, assets, and DID documents',
    capabilities: ['theme-resolution', 'asset-resolution', 'did-resolution', 'credential-resolution'],
    supportedMethods: ['cheqd:testnet', 'cheqd:mainnet'],
    version: '1.0.0'
  });
};

