/**
 * OCA Overlay Engine
 * 
 * This module provides the core functionality for loading and applying
 * OCA overlays to transform credential displays based on user context.
 */

import { 
  OCABundle, 
  Overlay, 
  UserContext, 
  CredentialBranding, 
  OverlayResult,
  OverlayEngineConfig,
  ValidationResult
} from './types.js';

export class OCAOverlayEngine {
  private overlayCache = new Map<string, OCABundle>();
  private appliedOverlayCache = new Map<string, OverlayResult>();
  private config: OverlayEngineConfig;

  constructor(config: Partial<OverlayEngineConfig> = {}) {
    this.config = {
      cache: true,
      timeout: 10000,
      verifySignature: false,
      fallbackToGitHub: true,
      ...config
    };
  }

  /**
   * Load overlay bundle from DID-Linked Resource or GitHub fallback
   */
  async loadOverlayBundle(schemaId: string): Promise<OCABundle | null> {
    // Check cache first
    if (this.config.cache && this.overlayCache.has(schemaId)) {
      return this.overlayCache.get(schemaId)!;
    }

    try {
      // Try DID-Linked Resource first
      const dlrUrl = `${schemaId};resource=oca-bundle`;
      const dlrResponse = await this.fetchWithTimeout(dlrUrl);
      
      if (dlrResponse.ok) {
        const bundle = await dlrResponse.json();
        if (this.validateOverlayBundle(bundle).valid) {
          if (this.config.cache) {
            this.overlayCache.set(schemaId, bundle);
          }
          return bundle;
        }
      }

      // Fallback to GitHub
      if (this.config.fallbackToGitHub) {
        const githubUrl = this.getGitHubOverlayUrl(schemaId);
        const githubResponse = await this.fetchWithTimeout(githubUrl);
        
        if (githubResponse.ok) {
          const bundle = await githubResponse.json();
          if (this.validateOverlayBundle(bundle).valid) {
            if (this.config.cache) {
              this.overlayCache.set(schemaId, bundle);
            }
            return bundle;
          }
        }
      }

      return null;
    } catch (error) {
      console.warn(`Failed to load OCA bundle for ${schemaId}:`, error);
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
    const cacheKey = this.getCacheKey((baseSchema.$id as string | undefined) || 'unknown', context);
    
    if (this.config.cache && this.appliedOverlayCache.has(cacheKey)) {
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
      requiredFields: [...new Set(requiredFields)]
    };

    if (this.config.cache) {
      this.appliedOverlayCache.set(cacheKey, result);
    }

    return result;
  }

  /**
   * Apply label overlay with context-aware transformations
   */
  private applyLabelOverlay(uiSchema: Record<string, unknown>, overlay: Overlay, context: UserContext): Record<string, unknown> {
    if (!overlay.attribute_labels) return uiSchema;

    const newUiSchema = { ...uiSchema };
    
    for (const [attribute, label] of Object.entries(overlay.attribute_labels)) {
      const contextualLabel = this.getContextualLabel(label, context);
      
      if (!newUiSchema[attribute]) {
        newUiSchema[attribute] = {};
      }
      (newUiSchema[attribute] as Record<string, unknown>)['ui:title'] = contextualLabel;
    }

    return newUiSchema;
  }

  /**
   * Apply information overlay for help text and descriptions
   */
  private applyInformationOverlay(uiSchema: Record<string, unknown>, overlay: Overlay): Record<string, unknown> {
    if (!overlay.attribute_information) return uiSchema;

    const newUiSchema = { ...uiSchema };
    
    for (const [attribute, info] of Object.entries(overlay.attribute_information)) {
      if (!newUiSchema[attribute]) {
        newUiSchema[attribute] = {};
      }
      (newUiSchema[attribute] as Record<string, unknown>)['ui:description'] = info;
    }

    return newUiSchema;
  }

  /**
   * Apply format overlay for field formatting
   */
  private applyFormatOverlay(uiSchema: Record<string, unknown>, overlay: Overlay): Record<string, unknown> {
    if (!overlay.attribute_formats) return uiSchema;

    const newUiSchema = { ...uiSchema };
    
    for (const [attribute, format] of Object.entries(overlay.attribute_formats)) {
      if (!newUiSchema[attribute]) {
        newUiSchema[attribute] = {};
      }
      (newUiSchema[attribute] as Record<string, unknown>)['ui:format'] = format;
    }

    return newUiSchema;
  }

  /**
   * Apply conditional overlay for context-based field visibility
   */
  private applyConditionalOverlay(
    schema: Record<string, unknown>,
    overlay: Overlay,
    context: UserContext
  ): { schema: Record<string, unknown>; uiSchema: Record<string, unknown>; hiddenFields: string[]; requiredFields: string[] } {
    if (!overlay.conditional_overlay) {
      return { schema, uiSchema: {}, hiddenFields: [], requiredFields: [] };
    }

    const newSchema = { ...schema };
    const conditionalUiSchema: Record<string, unknown> = {};
    const hiddenFields: string[] = [];
    const requiredFields: string[] = [];

    for (const condition of overlay.conditional_overlay) {
      if (this.shouldApplyCondition(condition as unknown as Record<string, unknown> & { condition?: string }, context)) {
        // Hide attributes for this context
        for (const hiddenAttr of condition.hidden_attributes) {
          conditionalUiSchema[hiddenAttr] = { 'ui:widget': 'hidden' };
          hiddenFields.push(hiddenAttr);
        }

        // Mark required attributes
        if (condition.required_attributes) {
          requiredFields.push(...condition.required_attributes);
        }
      }
    }

    return { schema: newSchema, uiSchema: conditionalUiSchema, hiddenFields, requiredFields };
  }

  /**
   * Get contextual label based on user role
   */
  private getContextualLabel(label: string, context: UserContext): string {
    if (context.role === 'creator') {
      return label
        .replace(/Asset/g, 'Content')
        .replace(/Identifier/g, 'Hash')
        .replace(/Entity/g, 'Creator')
        .replace(/Institution/g, 'Platform')
        .replace(/Compliance/g, 'Verification')
        .replace(/Registration/g, 'Proof')
        .replace(/Certificate/g, 'Badge')
        .replace(/Application/g, 'App')
        .replace(/Software/g, 'Code')
        .replace(/Developer/g, 'Creator')
        .replace(/Organization/g, 'Team')
        .replace(/Repository/g, 'Source')
        .replace(/License/g, 'Rights')
        .replace(/Audit/g, 'Check')
        .replace(/Metadata/g, 'Info');
    } else if (context.role === 'institution') {
      return label
        .replace(/Content/g, 'Asset')
        .replace(/Hash/g, 'Identifier')
        .replace(/Creator/g, 'Entity')
        .replace(/Platform/g, 'Institution')
        .replace(/Verification/g, 'Compliance')
        .replace(/Proof/g, 'Registration')
        .replace(/Badge/g, 'Certificate')
        .replace(/App/g, 'Application')
        .replace(/Code/g, 'Software')
        .replace(/Team/g, 'Organization')
        .replace(/Source/g, 'Repository')
        .replace(/Rights/g, 'License')
        .replace(/Check/g, 'Audit')
        .replace(/Info/g, 'Metadata');
    } else if (context.role === 'regulator') {
      return label
        .replace(/Content/g, 'Digital Asset')
        .replace(/Hash/g, 'Cryptographic Identifier')
        .replace(/Creator/g, 'Original Entity')
        .replace(/Platform/g, 'Issuing Institution')
        .replace(/App/g, 'Software Application')
        .replace(/Code/g, 'Source Code')
        .replace(/Team/g, 'Issuing Organization')
        .replace(/Source/g, 'Code Repository')
        .replace(/Rights/g, 'Licensing Information')
        .replace(/Check/g, 'Audit Trail')
        .replace(/Info/g, 'Compliance Metadata')
        .replace(/Proof/g, 'Verification Record')
        .replace(/Badge/g, 'Certification Document');
    } else if (context.role === 'consumer') {
      return label
        .replace(/Asset/g, 'Item')
        .replace(/Identifier/g, 'ID')
        .replace(/Entity/g, 'Creator')
        .replace(/Institution/g, 'Company')
        .replace(/Compliance/g, 'Verified')
        .replace(/Registration/g, 'Created')
        .replace(/Certificate/g, 'Proof')
        .replace(/Application/g, 'App')
        .replace(/Software/g, 'Program')
        .replace(/Developer/g, 'Maker')
        .replace(/Organization/g, 'Team')
        .replace(/Repository/g, 'Code')
        .replace(/License/g, 'Terms')
        .replace(/Audit/g, 'Check')
        .replace(/Metadata/g, 'Details');
    }
    return label;
  }

  /**
   * Check if condition should be applied for current context
   */
  private shouldApplyCondition(condition: Record<string, unknown> & { condition?: string }, context: UserContext): boolean {
    if (!condition.condition) {
      return false;
    }
    const conditionStr = condition.condition.toLowerCase();
    return conditionStr.includes(context.role);
  }

  /**
   * Get GitHub URL for overlay bundle
   */
  private getGitHubOverlayUrl(schemaId: string): string {
    // Extract schema name from schema ID
    const match = schemaId.match(/\/([^/]+)\/schema\.json$/);
    const schemaName = match?.[1] || 'unknown';
    
    return `https://raw.githubusercontent.com/decentralized-identity/credential-schemas/main/community-schemas/OriginVault/draft-schemas/${schemaName}/oca-bundle.json`;
  }

  /**
   * Validate overlay bundle structure and security
   */
  validateOverlayBundle(bundle: OCABundle): ValidationResult {
    const errors: string[] = [];
    
    // Validate capture base
    if (!bundle.capture_base?.type || bundle.capture_base.type !== 'CaptureBase') {
      errors.push('Invalid capture base type');
    }
    
    // Validate overlays
    for (const overlay of bundle.overlays) {
      if (!overlay.type?.startsWith('spec/overlays/')) {
        errors.push(`Invalid overlay type: ${overlay.type}`);
      }
      
      // Validate conditional overlays don't expose sensitive data
      if (overlay.type === 'spec/overlays/conditional/1.0') {
        this.validateConditionalOverlay(overlay as unknown as Record<string, unknown> & { conditional_overlay?: Array<Record<string, unknown> & { condition?: string }> }, errors);
      }
    }
    
    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Validate conditional overlay security
   */
  private validateConditionalOverlay(overlay: Record<string, unknown> & { conditional_overlay?: Array<Record<string, unknown> & { condition?: string }> }, errors: string[]): void {
    // Ensure institutional contexts cannot hide required compliance fields
    const institutionalConditions = overlay.conditional_overlay?.filter(
      (cond: Record<string, unknown> & { condition?: string }) => cond.condition?.includes('institution')
    );
    
    for (const condition of institutionalConditions || []) {
      const hiddenFields = (condition.hidden_attributes as string[] | undefined) || [];
      const complianceFields = ['regulatory_info', 'compliance_metadata', 'audit_trail'];
      
      const hiddenComplianceFields = hiddenFields.filter(
        (field: string) => complianceFields.includes(field)
      );
      
      if (hiddenComplianceFields.length > 0) {
        errors.push(`Institutional context cannot hide compliance fields: ${hiddenComplianceFields.join(', ')}`);
      }
    }
  }

  /**
   * Get cache key for overlay result
   */
  private getCacheKey(schemaId: string, context: UserContext): string {
    return `${schemaId}:${JSON.stringify(context)}`;
  }

  /**
   * Fetch with timeout
   */
  private async fetchWithTimeout(url: string): Promise<Response> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.config.timeout);
    
    try {
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);
      return response;
    } catch (error) {
      clearTimeout(timeoutId);
      throw error;
    }
  }

  /**
   * Clear caches
   */
  clearCache(): void {
    this.overlayCache.clear();
    this.appliedOverlayCache.clear();
  }
}
