/**
 * OCA (Overlays Capture Architecture) Types
 * 
 * This file defines TypeScript interfaces for OCA overlay bundles,
 * user contexts, and credential transformations.
 */

// Base OCA interfaces
export interface OCABundle {
  capture_base: CaptureBase;
  overlays: Overlay[];
}

export interface CaptureBase {
  "@context": string;
  type: string;
  classification: string;
  attributes: Record<string, AttributeType>;
  flagged_attributes: string[];
}

export type AttributeType = 'Text' | 'Number' | 'Boolean' | 'DateTime' | 'Object' | 'Array';

export interface Overlay {
  "@context": string;
  type: OverlayType;
  capture_base: string;
  attribute_labels?: Record<string, string>;
  attribute_information?: Record<string, string>;
  attribute_formats?: Record<string, string>;
  credential_branding?: CredentialBranding;
  conditional_overlay?: ConditionalOverlay[];
}

export type OverlayType = 
  | "spec/overlays/label/1.0"
  | "spec/overlays/information/1.0"
  | "spec/overlays/format/1.0"
  | "spec/overlays/conditional/1.0"
  | "spec/overlays/credential_branding/1.0";

export interface CredentialBranding {
  logo?: string;
  primary_background_color?: string;
  secondary_background_color?: string;
  primary_attribute?: string;
  secondary_attribute?: string;
  issued_date_attribute?: string;
}

export interface ConditionalOverlay {
  attribute_name: string;
  condition: string;
  hidden_attributes: string[];
  required_attributes?: string[];
}

// User context for context-aware transformations
export interface UserContext {
  role: 'creator' | 'institution' | 'regulator' | 'consumer';
  experience_level: 'novice' | 'intermediate' | 'expert';
  use_case: 'display' | 'verification' | 'compliance' | 'trading';
  locale: string;
}

// Overlay application result
export interface OverlayResult {
  uiSchema: Record<string, unknown>;
  branding: CredentialBranding | null;
  transformedSchema: Record<string, unknown>;
  hiddenFields: string[];
  requiredFields: string[];
}

// Schema entry for registry
export interface SchemaEntry {
  name: string;
  title: string;
  description: string;
  category: string;
  version: string;
  schemaUrl: string;
  contextUrl: string;
  ocaBundleUrl: string;
  exampleUrl?: string;
  documentation?: string;
  useCases: UseCase[];
  supportedContexts: UserContext['role'][];
}

export interface UseCase {
  role: UserContext['role'];
  description: string;
  example: string;
  benefits: string[];
}

// Validation result
export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

// Configuration for overlay engine
export interface OverlayEngineConfig {
  cache: boolean;
  timeout: number;
  verifySignature: boolean;
  fallbackToGitHub: boolean;
}

