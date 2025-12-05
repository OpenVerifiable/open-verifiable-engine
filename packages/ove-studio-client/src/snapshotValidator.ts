/**
 * Main snapshot validation interface per REG-0002
 * Combines all validation steps into a cohesive API
 */

import { 
  Snapshot, 
  SnapshotValidation, 
  parseSnapshot, 
  validateSnapshot, 
  isMonotonic 
} from './snapshot.js';
import { ProofSuite, createDefaultProofSuite } from './proofSuites.js';
import { 
  verifySnapshotHashes, 
  verifySnapshotProof, 
  checkStatusListEntry 
} from './verification.js';
import { ResourceResolver } from './resolver.js';

export interface SnapshotValidationOptions {
  proofSuite?: ProofSuite;
  resolver?: ResourceResolver;
  lastSeenSnapshotNumber?: number;
  skipHashVerification?: boolean;
  skipProofVerification?: boolean;
  skipStatusCheck?: boolean;
}

export interface SnapshotValidationResult {
  success: boolean;
  snapshot?: Snapshot;
  errors: string[];
  warnings: string[];
  details: {
    parseSuccess: boolean;
    validationSuccess: boolean;
    proofVerificationSuccess: boolean;
    hashVerificationSuccess: boolean;
    statusCheckSuccess: boolean;
    monotonicCheckSuccess: boolean;
    snapshotNumber: number;
    siteDid: string;
  };
}

/**
 * Complete snapshot validation implementation
 */
export class SnapshotValidator implements SnapshotValidation {
  private defaultProofSuite: ProofSuite;
  private defaultResolver?: ResourceResolver;

  constructor(options?: { defaultResolver?: ResourceResolver }) {
    this.defaultProofSuite = createDefaultProofSuite();
    this.defaultResolver = options?.defaultResolver;
  }

  parse(json: unknown): Snapshot {
    return parseSnapshot(json);
  }

  async validate(snapshot: Snapshot): Promise<void> {
    return validateSnapshot(snapshot);
  }

  async verifyProof(snapshot: Snapshot, did: string): Promise<boolean> {
    const result = await verifySnapshotProof(snapshot, did, this.defaultProofSuite);
    return result.success;
  }

  async checkStatus(statusListRef: string | undefined, id: string): Promise<"active" | "revoked"> {
    if (!this.defaultResolver) {
      throw new Error('No resolver available for status check');
    }
    return checkStatusListEntry(statusListRef, id, this.defaultResolver);
  }

  async verifyHashes(snapshot: Snapshot): Promise<boolean> {
    if (!this.defaultResolver) {
      throw new Error('No resolver available for hash verification');
    }
    
    const results = await verifySnapshotHashes(snapshot, this.defaultResolver);
    return results.every(result => result.success);
  }

  isMonotonic(incoming: number, lastSeen: number): boolean {
    return isMonotonic(incoming, lastSeen);
  }

  /**
   * Comprehensive snapshot validation with detailed results
   */
  async validateSnapshot(
    json: unknown,
    options: SnapshotValidationOptions = {}
  ): Promise<SnapshotValidationResult> {
    const errors: string[] = [];
    const warnings: string[] = [];
    
    const details = {
      parseSuccess: false,
      validationSuccess: false,
      proofVerificationSuccess: false,
      hashVerificationSuccess: false,
      statusCheckSuccess: false,
      monotonicCheckSuccess: false,
      snapshotNumber: 0,
      siteDid: ''
    };

    let snapshot: Snapshot | undefined;

    // Step 1: Parse
    try {
      snapshot = this.parse(json);
      details.parseSuccess = true;
      details.snapshotNumber = snapshot.snapshotNumber;
      details.siteDid = snapshot.siteDid;
    } catch (error) {
      errors.push(`Parse error: ${error}`);
      return { success: false, errors, warnings, details };
    }

    // Step 2: Validate structure and invariants
    try {
      await this.validate(snapshot);
      details.validationSuccess = true;
    } catch (error) {
      errors.push(`Validation error: ${error}`);
    }

    // Step 3: Monotonic check
    if (options.lastSeenSnapshotNumber !== undefined) {
      if (this.isMonotonic(snapshot.snapshotNumber, options.lastSeenSnapshotNumber)) {
        details.monotonicCheckSuccess = true;
      } else {
        errors.push(`Rollback detected: incoming ${snapshot.snapshotNumber} <= last seen ${options.lastSeenSnapshotNumber}`);
      }
    } else {
      details.monotonicCheckSuccess = true; // No previous snapshot to compare
    }

    // Step 4: Proof verification
    if (!options.skipProofVerification) {
      const proofSuite = options.proofSuite || this.defaultProofSuite;
      try {
        const proofValid = await this.verifyProof(snapshot, snapshot.siteDid);
        details.proofVerificationSuccess = proofValid;
        if (!proofValid) {
          errors.push('Proof verification failed');
        }
      } catch (error) {
        errors.push(`Proof verification error: ${error}`);
      }
    } else {
      details.proofVerificationSuccess = true; // Skipped
    }

    // Step 5: Hash verification
    if (!options.skipHashVerification && options.resolver) {
      try {
        const hashValid = await this.verifyHashes(snapshot);
        details.hashVerificationSuccess = hashValid;
        if (!hashValid) {
          errors.push('Hash verification failed');
        }
      } catch (error) {
        errors.push(`Hash verification error: ${error}`);
      }
    } else {
      details.hashVerificationSuccess = true; // Skipped or no resolver
    }

    // Step 6: Status check
    if (!options.skipStatusCheck && options.resolver) {
      try {
        const status = await this.checkStatus(snapshot.statusListRef, snapshot.snapshotId);
        details.statusCheckSuccess = status === 'active';
        if (status === 'revoked') {
          errors.push('Snapshot is revoked in status list');
        }
      } catch (error) {
        warnings.push(`Status check warning: ${error}`);
        details.statusCheckSuccess = true; // Treat as success with warning
      }
    } else {
      details.statusCheckSuccess = true; // Skipped or no resolver
    }

    const success = errors.length === 0;
    
    return {
      success,
      snapshot: success ? snapshot : undefined,
      errors,
      warnings,
      details
    };
  }

  /**
   * Quick validation for basic snapshot integrity
   */
  async quickValidate(json: unknown): Promise<boolean> {
    try {
      const snapshot = this.parse(json);
      await this.validate(snapshot);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Set default resolver for this validator
   */
  setResolver(resolver: ResourceResolver): void {
    this.defaultResolver = resolver;
  }

  /**
   * Set default proof suite for this validator
   */
  setProofSuite(proofSuite: ProofSuite): void {
    this.defaultProofSuite = proofSuite;
  }
}

/**
 * Create a default snapshot validator
 */
export function createSnapshotValidator(options?: { resolver?: ResourceResolver }): SnapshotValidator {
  return new SnapshotValidator({ defaultResolver: options?.resolver });
}
