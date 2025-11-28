/**
 * OCA (Overlays Capture Architecture) Types
 * 
 * Types for tenant branding and UI customization via OCA overlays
 */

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
  locale?: string;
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
  role?: 'creator' | 'institution' | 'auditor' | 'consumer';
  hidden_attributes?: string[];
  required_attributes?: string[];
}

export interface UserContext {
  role: 'creator' | 'institution' | 'regulator' | 'consumer';
  experience_level: 'novice' | 'intermediate' | 'expert';
  use_case: 'display' | 'verification' | 'compliance' | 'trading';
  locale: string;
}

export interface OverlayResult {
  uiSchema: Record<string, unknown>;
  branding: CredentialBranding | null;
  transformedSchema: Record<string, unknown>;
  hiddenFields: string[];
  requiredFields: string[];
}

