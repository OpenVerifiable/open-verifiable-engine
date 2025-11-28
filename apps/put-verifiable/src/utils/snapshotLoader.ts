/**
 * Snapshot loading and content resolution utilities
 * Per DEV-0004: Webapp Routing & RJSF Renderer
 */

import { 
  parseSnapshot, 
  validateSnapshot, 
  createSnapshotValidator 
} from '@open-verifiable/core';
import { getSharedResolver } from './resolver';

// Import mock registry data
import pageHomeVC from '@open-verifiable/mock-registry/src/data/page-home.vc.json';
import pageAboutVC from '@open-verifiable/mock-registry/src/data/page-about.vc.json';
import pageSchemaRegistryVC from '@open-verifiable/mock-registry/src/data/page-schema-registry.vc.json';
import pageContentRegistryVC from '@open-verifiable/mock-registry/src/data/page-content-registry.vc.json';
import pageCommunityVC from '@open-verifiable/mock-registry/src/data/page-community.vc.json';
import pageDeveloperFrameworksVC from '@open-verifiable/mock-registry/src/data/page-developer-frameworks.vc.json';
import pageC2PACAWGVC from '@open-verifiable/mock-registry/src/data/page-c2pa-cawg.vc.json';
import pageBuilderVC from '@open-verifiable/mock-registry/src/data/page-builder.vc.json';
import pagePutWebHomeVC from '@open-verifiable/mock-registry/src/data/page-put-web-home.vc.json';
import pagePutWebVerifyVC from '@open-verifiable/mock-registry/src/data/page-put-web-verify.vc.json';
import putWebSnapshot from '@open-verifiable/mock-registry/src/data/put-web-snapshot.json';
import pageContentSchema from '@open-verifiable/mock-registry/src/data/PageContent@1.0.schema.json';
import pageContentUISchema from '@open-verifiable/mock-registry/src/data/PageContent.ui@1.0.json';

// Use put-web snapshot for put-verifiable app
const MOCK_SNAPSHOT = putWebSnapshot;

// Mock registry data is now imported from @open-verifiable/mock-registry

/**
 * Load and validate the snapshot
 */
export async function loadSnapshot(): Promise<any> {
  try {
    // In a real implementation, this would:
    // 1. Fetch the snapshot from the DID-linked resource
    // 2. Verify the signature
    // 3. Validate the structure
    
    // For now, use mock data
    const snapshotData = MOCK_SNAPSHOT;
    
    // Parse and validate the snapshot
    const snapshot = parseSnapshot(snapshotData);
    await validateSnapshot(snapshot);
    
    // Use the shared resolver that includes all resources including the logo
    const mockResolver = getSharedResolver();
    const validator = createSnapshotValidator({ resolver: mockResolver });
    
    // Validate the snapshot
    const validationResult = await validator.validateSnapshot(snapshot, {
      skipHashVerification: true, // Skip for mock data
      skipProofVerification: true, // Skip for mock data
    });
    
    if (!validationResult.success) {
      throw new Error(`Snapshot validation failed: ${validationResult.errors.join(', ')}`);
    }
    
    return snapshot;
  } catch (error) {
    console.error('Failed to load snapshot:', error);
    throw error;
  }
}

/**
 * Resolve content by contentRef
 */
export async function resolveContent(contentRef: string): Promise<any> {
  try {
    // In a real implementation, this would:
    // 1. Look up the contentRef in the snapshot resources
    // 2. Fetch the content from the DID-linked resource
    // 3. Verify the content hash
    // 4. Parse and return the content
    
    // Map contentRef to mock registry data
    const contentMap: Record<string, any> = {
      'home-page': pagePutWebHomeVC,
      'verify-page': pagePutWebVerifyVC,
      // Keep legacy pages for backward compatibility
      'about-page': pageAboutVC,
      'schema-registry-page': pageSchemaRegistryVC,
      'content-registry-page': pageContentRegistryVC,
      'community-page': pageCommunityVC,
      'developer-frameworks-page': pageDeveloperFrameworksVC,
      'c2pa-cawg-page': pageC2PACAWGVC,
      'builder-page': pageBuilderVC,
    };
    
    const vcData = contentMap[contentRef];
    
    if (!vcData) {
      throw new Error(`Content not found for ref: ${contentRef}`);
    }
    
    // Extract the credential subject content and convert to our expected format
    const credentialSubject = vcData.credentialSubject;
    
    // Convert VC format to our component format
    const content = {
      schema: pageContentSchema,
      uiSchema: pageContentUISchema,
      data: {
        '@context': 'https://schema.org',
        '@type': credentialSubject['@type'] || 'WebPage',
        name: credentialSubject.name,
        description: credentialSubject.description,
        author: credentialSubject.author,
        // Map content to mainEntity - if content has sections, preserve them
        mainEntity: credentialSubject.content?.sections 
          ? { sections: credentialSubject.content.sections }
          : credentialSubject.content, // The structured content
      },
    };
    
    return content;
  } catch (error) {
    console.error(`Failed to resolve content for ref ${contentRef}:`, error);
    throw error;
  }
}

/**
 * Get all available routes from the snapshot
 */
export function getRoutes(snapshot: any): any[] {
  return snapshot?.routes || [];
}

/**
 * Find a route by path
 */
export function findRouteByPath(snapshot: any, path: string): any | null {
  const routes = getRoutes(snapshot);
  return routes.find(route => route.path === path) || null;
}

