export function addNumbers(left: number, right: number): number {
  return left + right;
}

// Core functionality
export * from './resolver.js';
export * from './statusList.js';
export * from './slugRegistry.js';
export * from './pageBundle.js';

// Snapshot verification system (DEV-0002)
export * from './snapshot.js';
export * from './proofSuites.js';
export * from './verification.js';
export * from './snapshotValidator.js';

// API exports (DEV-0003)
export * from './api/dlrHelpers.js';
export * from './api/mutator.js';
export * from './api/cheqdClient.js';

// Configuration system exports
// export * from './config/index.js'; // Commented out - config directory doesn't exist

// OCA (Overlays Capture Architecture) exports
export * from './oca/index.js';


