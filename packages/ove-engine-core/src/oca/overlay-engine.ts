/**
 * OCA Overlay Engine
 * 
 * Loads and applies OCA overlays for tenant branding and UI customization.
 * Supports tenant-specific overlays from Cheqd DLR or GitHub fallback.
 */

import type { Pool } from 'pg';
import type {
  OCABundle,
  Overlay,
  UserContext,
  CredentialBranding,
  OverlayResult,
} from './types.js';

export class OCAOverlayEngine {
  private overlayCache = new Map<string, OCABundle>();
  private appliedOverlayCache = new Map<string, OverlayResult>();

  constructor(private pool?: Pool) {}

  /**
   * Load overlay bundle for tenant and schema
   * 
   * Priority:
   * 1. Tenant-specific OCA bundle (from tenant.metadata.ocaBundleId)
   * 2. Default OCA bundle (from GitHub)
   */
  async loadOverlayForTenant(
    tenantId: string,
    schemaId: string
  ): Promise<OCABundle | null> {
    const cacheKey = `${tenantId}:${schemaId}`;
    
    if (this.overlayCache.has(cacheKey)) {
      return this.overlayCache.get(cacheKey)!;
    }

    try {
      // Get tenant metadata
      if (this.pool) {
        const tenantResult = await this.pool.query(
          'SELECT metadata FROM tenants WHERE id = $1',
          [tenantId]
        );

        if (tenantResult.rows.length > 0) {
          const metadata = tenantResult.rows[0].metadata;
          const ocaBundleId = metadata?.ocaBundleId;

          if (ocaBundleId) {
            // Load tenant-specific overlay from Cheqd DLR
            const bundle = await this.loadFromCheqd(ocaBundleId);
            if (bundle) {
              this.overlayCache.set(cacheKey, bundle);
              return bundle;
            }
          }
        }
      }

      // Fallback to default OCA bundle from GitHub
      const bundle = await this.loadDefault(schemaId);
      if (bundle) {
        this.overlayCache.set(cacheKey, bundle);
        return bundle;
      }

      return null;
    } catch (error) {
      console.warn(`Failed to load OCA bundle for tenant ${tenantId}, schema ${schemaId}:`, error);
      return null;
    }
  }

  /**
   * Load overlay from Cheqd DID-Linked Resource
   */
  private async loadFromCheqd(dlrId: string): Promise<OCABundle | null> {
    try {
      // Resolve DLR from Cheqd
      // Format: did:cheqd:testnet:...?resourceName=oca-bundle
      const resolverUrl = process.env.CHEQD_RESOLVER_URL || 'https://resolver.cheqd.net/1.0/identifiers';
      const url = `${resolverUrl}/${dlrId}`;
      
      const response = await fetch(url);
      if (!response.ok) {
        return null;
      }

      await response.json(); // Extract resource from DID document
      // This is simplified - actual DLR resolution is more complex
      
      return null; // Placeholder - would need full DLR resolution
    } catch (error) {
      console.warn(`Failed to load OCA bundle from Cheqd ${dlrId}:`, error);
      return null;
    }
  }

  /**
   * Load default OCA bundle from GitHub
   */
  private async loadDefault(schemaId: string): Promise<OCABundle | null> {
    try {
      // Extract schema name from schema ID
      const match = schemaId.match(/\/([^/]+)\/schema\.json$/);
      const schemaName = match?.[1] || schemaId.split('/').pop()?.replace('.json', '') || 'unknown';
      
      const githubUrl = `https://raw.githubusercontent.com/decentralized-identity/credential-schemas/main/community-schemas/OriginVault/draft-schemas/${schemaName}/oca-bundle.json`;
      
      const response = await fetch(githubUrl);
      if (!response.ok) {
        return null;
      }

      const bundle = await response.json();
      return bundle as OCABundle;
    } catch (error) {
      console.warn(`Failed to load default OCA bundle for ${schemaId}:`, error);
      return null;
    }
  }

  /**
   * Apply overlays to transform schema and UI based on user context
   */
  applyOverlays(
    baseSchema: Record<string, unknown>,
    bundle: OCABundle,
    context: UserContext
  ): OverlayResult {
    const schemaId = typeof baseSchema.$id === 'string' ? baseSchema.$id : 'unknown';
    const cacheKey = this.getCacheKey(schemaId, context);
    
    if (this.appliedOverlayCache.has(cacheKey)) {
      return this.appliedOverlayCache.get(cacheKey)!;
    }

    let uiSchema: Record<string, unknown> = {};
    let branding: CredentialBranding | null = null;
    let transformedSchema = { ...baseSchema };
    let hiddenFields: string[] = [];
    let requiredFields: string[] = [];

    // Apply each overlay type
    for (const overlay of bundle.overlays) {
      switch (overlay.type) {
        case "spec/overlays/label/1.0":
          uiSchema = this.applyLabelOverlay(uiSchema, overlay, context);
          break;
        
        case "spec/overlays/information/1.0":
          uiSchema = this.applyInformationOverlay(uiSchema, overlay);
          break;
        
        case "spec/overlays/format/1.0":
          uiSchema = this.applyFormatOverlay(uiSchema, overlay);
          break;
        
        case "spec/overlays/conditional/1.0": {
          const conditional = this.applyConditionalOverlay(transformedSchema, overlay, context);
          transformedSchema = conditional.schema;
          uiSchema = { ...uiSchema, ...conditional.uiSchema };
          hiddenFields = [...hiddenFields, ...conditional.hiddenFields];
          requiredFields = [...requiredFields, ...conditional.requiredFields];
          break;
        }
        
        case "spec/overlays/credential_branding/1.0":
          branding = overlay.credential_branding || null;
          break;
      }
    }

    const result: OverlayResult = {
      uiSchema,
      branding,
      transformedSchema,
      hiddenFields: [...new Set(hiddenFields)],
      requiredFields: [...new Set(requiredFields)],
    };

    this.appliedOverlayCache.set(cacheKey, result);
    return result;
  }

  /**
   * Apply label overlay with locale support
   */
  private applyLabelOverlay(
    uiSchema: Record<string, unknown>,
    overlay: Overlay,
    context: UserContext
  ): Record<string, unknown> {
    // Only apply if locale matches or no locale specified
    if (overlay.locale && overlay.locale !== context.locale) {
      return uiSchema;
    }

    if (overlay.attribute_labels) {
      for (const [key, label] of Object.entries(overlay.attribute_labels)) {
        if (!uiSchema[key]) {
          uiSchema[key] = {};
        }
        (uiSchema[key] as Record<string, unknown>)['ui:label'] = label;
      }
    }

    return uiSchema;
  }

  /**
   * Apply information overlay (help text)
   */
  private applyInformationOverlay(uiSchema: Record<string, unknown>, overlay: Overlay): Record<string, unknown> {
    if (overlay.attribute_information) {
      for (const [key, info] of Object.entries(overlay.attribute_information)) {
        if (!uiSchema[key]) {
          uiSchema[key] = {};
        }
        (uiSchema[key] as Record<string, unknown>)['ui:help'] = info;
      }
    }

    return uiSchema;
  }

  /**
   * Apply format overlay (display formatting)
   */
  private applyFormatOverlay(uiSchema: Record<string, unknown>, overlay: Overlay): Record<string, unknown> {
    if (overlay.attribute_formats) {
      for (const [key, format] of Object.entries(overlay.attribute_formats)) {
        if (!uiSchema[key]) {
          uiSchema[key] = {};
        }
        (uiSchema[key] as Record<string, unknown>)['ui:format'] = format;
      }
    }

    return uiSchema;
  }

  /**
   * Apply conditional overlay (role-based hiding)
   */
  private applyConditionalOverlay(
    schema: Record<string, unknown>,
    overlay: Overlay,
    context: UserContext
  ): {
    schema: Record<string, unknown>;
    uiSchema: Record<string, unknown>;
    hiddenFields: string[];
    requiredFields: string[];
  } {
    const hiddenFields: string[] = [];
    const requiredFields: string[] = [];
    let transformedSchema = { ...schema };

    if (overlay.conditional_overlay) {
      for (const conditional of overlay.conditional_overlay) {
        // Check if role matches
        if (conditional.role && conditional.role !== context.role) {
          continue;
        }

        // Hide attributes
        if (conditional.hidden_attributes) {
          hiddenFields.push(...conditional.hidden_attributes);
          transformedSchema = this.hideAttributes(transformedSchema, conditional.hidden_attributes);
        }

        // Require attributes
        if (conditional.required_attributes) {
          requiredFields.push(...conditional.required_attributes);
          transformedSchema = this.requireAttributes(transformedSchema, conditional.required_attributes);
        }
      }
    }

    return {
      schema: transformedSchema,
      uiSchema: {},
      hiddenFields,
      requiredFields,
    };
  }

  /**
   * Hide attributes from schema
   */
  private hideAttributes(schema: Record<string, unknown>, attributes: string[]): Record<string, unknown> {
    const result = { ...schema };
    
    const properties = result.properties as Record<string, unknown> | undefined;
    if (properties) {
      result.properties = { ...properties };
      for (const attr of attributes) {
        delete (result.properties as Record<string, unknown>)[attr];
      }
    }

    return result;
  }

  /**
   * Require attributes in schema
   */
  private requireAttributes(schema: Record<string, unknown>, attributes: string[]): Record<string, unknown> {
    const result = { ...schema };
    
    if (!result.required) {
      result.required = [];
    }

    const required = result.required as string[];
    for (const attr of attributes) {
      if (!required.includes(attr)) {
        required.push(attr);
      }
    }

    return result;
  }

  /**
   * Generate cache key
   */
  private getCacheKey(schemaId: string, context: UserContext): string {
    return `${schemaId}:${context.role}:${context.locale}:${context.use_case}`;
  }
}

