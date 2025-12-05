/**
 * OCA (Overlays Capture Architecture) Module
 * 
 * This module provides OCA overlay functionality for context-aware
 * credential display transformations.
 */

export * from './types.js';
export * from './overlayEngine.js';

// Re-export commonly used types and classes
export {
  OCAOverlayEngine
} from './overlayEngine.js';

export type {
  OCABundle,
  CaptureBase,
  Overlay,
  UserContext,
  CredentialBranding,
  OverlayResult,
  SchemaEntry,
  UseCase,
  ValidationResult,
  OverlayEngineConfig
} from './types.js';

