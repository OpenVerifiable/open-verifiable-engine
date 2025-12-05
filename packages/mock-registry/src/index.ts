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

// Import put-web page VCs and snapshot
import pagePutWebHome from './data/page-put-web-home.vc.json' with { type: 'json' };
import pagePutWebVerify from './data/page-put-web-verify.vc.json' with { type: 'json' };
import putWebSnapshot from './data/put-web-snapshot.json' with { type: 'json' };

export interface ResolverMetadata {
  name: string;
  type: 'mock' | 'http' | 'ipfs' | 'cheqd' | 'custom';
  description: string;
  capabilities: string[];
  supportedMethods: string[];
  version: string;
  endpoints?: string[];
}

export class MockResolver implements ResourceResolver {
  private uriToResource: Map<string, ResolvedResource>;
  public readonly metadata: ResolverMetadata;

  constructor(entries: Array<{ uri: string; data: unknown; contentType?: string }>, metadata?: Partial<ResolverMetadata>) {
    this.uriToResource = new Map(
      entries.map(e => [e.uri, { data: e.data as unknown, contentType: e.contentType }])
    );
    
    this.metadata = {
      name: 'Mock Registry Resolver',
      type: 'mock',
      description: 'Development resolver that serves mock data for themes, assets, and DID documents',
      capabilities: ['theme-resolution', 'asset-resolution', 'did-resolution', 'credential-resolution'],
      supportedMethods: ['cheqd:testnet', 'cheqd:mainnet'],
      version: '1.0.0',
      ...metadata
    };
  }

  async resolve(didResourceUri: string): Promise<ResolvedResource> {
    const found = this.uriToResource.get(didResourceUri);
    if (!found) throw new Error(`MockResolver: not found ${didResourceUri}`);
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

// Create a default mock resolver with theme data
export const createDefaultMockResolver = (): MockResolver => {
  return new MockResolver([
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
    // Theme-specific logos
    {
      uri: 'did:cheqd:testnet:asset-registry#default-logo',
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
    },
    {
      uri: 'did:cheqd:testnet:asset-registry#forest-green-logo',
      data: logo,
      contentType: 'image/png'
    },
    {
      uri: 'did:cheqd:testnet:asset-registry#sunset-warm-logo',
      data: logo,
      contentType: 'image/png'
    },
    // Put-Web snapshot and page VCs
    {
      uri: 'did:cheqd:testnet:put-web#put-web-snapshot',
      data: putWebSnapshot,
      contentType: 'application/json'
    },
    {
      uri: 'did:cheqd:testnet:put-web#home-page',
      data: pagePutWebHome,
      contentType: 'application/json'
    },
    {
      uri: 'did:cheqd:testnet:put-web#verify-page',
      data: pagePutWebVerify,
      contentType: 'application/json'
    },
    // Company DID document
    {
      uri: 'did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f',
      data: {
        "@context": "https://w3id.org/did-resolution/v1",
        "didDocument": {
          "@context": [
            "https://www.w3.org/ns/did/v1",
            "https://identity.foundation/.well-known/did-configuration/v1",
            "https://w3id.org/security/suites/ed25519-2020/v1"
          ],
          "id": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f",
          "verificationMethod": [
            {
              "id": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f#key-1",
              "type": "Ed25519VerificationKey2020",
              "controller": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f",
              "publicKeyMultibase": "z6MknBu5uBav736dTXHpAtkjAAKMLvTSNmSadVsSxGQzkS6g"
            }
          ],
          "authentication": [
            "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f#key-1"
          ],
          "service": [
            {
              "id": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f#linked-domain",
              "type": "LinkedDomains",
              "serviceEndpoint": "https://originvault.io/.well-known/did-configuration.json"
            }
          ]
        },
        "didResolutionMetadata": {
          "contentType": "application/did",
          "retrieved": "2025-09-11T23:08:32Z",
          "did": {
            "didString": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f",
            "methodSpecificId": "09cce196-d56d-508b-a3cf-ccbb5a51ea6f",
            "method": "cheqd"
          }
        },
        "didDocumentMetadata": {
          "created": "2024-12-17T07:58:46Z",
          "versionId": "196583e3-8e1e-4d38-b329-cc784481f0ce",
          "linkedResourceMetadata": [
            {
              "resourceURI": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f/resources/099c5a57-52fc-4ad1-b170-22f076e44b8d",
              "resourceCollectionId": "09cce196-d56d-508b-a3cf-ccbb5a51ea6f",
              "resourceId": "099c5a57-52fc-4ad1-b170-22f076e44b8d",
              "resourceName": "OriginVault Website VC",
              "resourceType": "VerifiableCredential",
              "mediaType": "application/json",
              "resourceVersion": "",
              "created": "2025-08-07T02:55:33Z",
              "checksum": "b29ea22f21b824559655057b22ba9a625f3977e8cb731bf1d3d25472e3afcbb5",
              "previousVersionId": null,
              "nextVersionId": "f32c93f7-ba4c-4a1d-89ff-8da7ef8570ed"
            },
            {
              "resourceURI": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f/resources/26f02891-c276-48af-841a-35154299924e",
              "resourceCollectionId": "09cce196-d56d-508b-a3cf-ccbb5a51ea6f",
              "resourceId": "26f02891-c276-48af-841a-35154299924e",
              "resourceName": "OriginVault.io Root Authorisation",
              "resourceType": "VerifiableAuthorisationForTrustChain",
              "mediaType": "application/json",
              "resourceVersion": "67ff6dd6-bd97-4e17-9098-9e7e13471efe",
              "created": "2025-08-09T14:53:38Z",
              "checksum": "af00bb357f8dbccdad869a70ba6ee4147d6ad585a214f675f73e99f2554993d0",
              "previousVersionId": null,
              "nextVersionId": null
            },
            {
              "resourceURI": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f/resources/eb074dd8-90d7-4f78-b511-257df3e901ec",
              "resourceCollectionId": "09cce196-d56d-508b-a3cf-ccbb5a51ea6f",
              "resourceId": "eb074dd8-90d7-4f78-b511-257df3e901ec",
              "resourceName": "Organization Credential",
              "resourceType": "VerifiableCredential",
              "mediaType": "text/plain; charset=utf-8",
              "resourceVersion": "",
              "created": "2025-08-07T02:27:26Z",
              "checksum": "f8f64d3149367f002bc01c74eae3c59e7fb9fc9398a8a521607f5022e2005636",
              "previousVersionId": null,
              "nextVersionId": null
            }
          ]
        }
      },
      contentType: 'application/json'
    },
  ], {
    name: 'OpenVerifiable Mock Registry',
    description: 'Development resolver serving themes, assets, and DID documents for the OpenVerifiable website renderer',
    capabilities: ['theme-resolution', 'asset-resolution', 'did-resolution', 'credential-resolution', 'snapshot-resolution'],
    supportedMethods: ['cheqd:testnet', 'cheqd:mainnet'],
    version: '1.0.0'
  });
};

// Export resolver metadata for inspection
export const getResolverInfo = () => {
  const resolver = createDefaultMockResolver();
  return {
    metadata: resolver.metadata,
    availableResources: resolver.getAvailableResources(),
    resourceCount: resolver.getAvailableResources().length
  };
};


