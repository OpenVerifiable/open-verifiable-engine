/**
 * Trust Policy Engine - Ported from OriginVault
 * Configurable scoring for different credential types
 */

/**
 * Privacy-preserving endorsement bucket
 */
export type EndorsementBucket = 
  | { type: 'exact'; value: number }
  | { type: 'range'; min: number; max: number }
  | { type: 'over'; min: number };

/**
 * Get minimum value from bucket for calculations
 */
function getBucketMin(bucket: EndorsementBucket): number {
  switch (bucket.type) {
    case 'exact':
      return bucket.value;
    case 'range':
      return bucket.min;
    case 'over':
      return bucket.min;
  }
}

export interface TrustPolicy {
  presence: { base: number };
  deviceBinding: { 
    base: number; 
    aaguidBonus: Record<string, number>;
    attestationBonus: Record<string, number>;
  };
  upload: { 
    base: number; 
    c2paBonus: { min: number; max: number };
  };
  anchoring: { bonus: number };
  // Risk flag penalties (moved from flag definitions)
  // Maps flagId to trust score penalty/boost
  riskPenalties: {
    [flagId: string]: number;
  };
}

export interface PresenceTrustParams {
  origin: string;
  timestamp: number;
  sessionId: string;
  ipAddress?: string;
  ephemeralDID: string;
}

export interface DeviceBindingTrustParams {
  aaguid?: string;
  attestationType?: string;
  backedUp?: boolean;
  deviceType?: string;
  continuity?: boolean;  // Same device key as previous upload
}

export interface UploadTrustParams {
  hasC2PA: boolean;
  hasPerceptualHash: boolean;
}

/**
 * History signals for contextual risk policy evaluation
 * These are neutral, factual signals - NOT reputation scores
 */
export interface HistorySignalsParams {
  accountAgeDays: number;
  totalUploads: number;
  verifiedUploads: number;
  priorRiskEvents: number;
  lastHighSeverityEventAt?: string;
  hasDeviceBindingCredential: boolean;
  deviceContinuityCount: number;
  velocityBuckets: {
    hour: number;
    day: number;
    week: number;
  };
  // Endorsement signals (from VECs)
  endorsementTiers?: {
    tier1: EndorsementBucket;
    tier2: EndorsementBucket;
    tier3: EndorsementBucket;
  };
  recentEndorsementsReceived?: EndorsementBucket;
}

export interface RegistryContext {
  registryService?: {
    isSubjectInRegistry(ownerDid: string, registryType: string, subjectDid: string): Promise<boolean>;
    getEntries(registryId: string): Promise<Array<{ subjectDid: string; metadata?: Record<string, unknown> }>>;
  };
  ownerDid?: string;  // DID of the user/tenant whose registries to check
  issuerRegistryId?: string;  // Specific registry ID to use for issuer checks
  keyRegistryId?: string;  // Specific registry ID to use for key checks
}

export class TrustPolicyEngine {
  private policy: TrustPolicy;
  private registryContext?: RegistryContext;

  constructor(registryContext?: RegistryContext) {
    this.registryContext = registryContext;
    this.policy = this.loadTrustPolicy();
  }

  /**
   * Load policy from registry context if available, otherwise use defaults
   */
  private loadTrustPolicy(): TrustPolicy {
    return {
      presence: { base: 1 },
      deviceBinding: {
        base: 15,
        aaguidBonus: {
          'adce0002-35bc-c60a-648b-0b25f1f05503': 5, // YubiKey
          'ee882879-721c-4913-9775-3dfcce97072a': 3, // Windows Hello
          '6d44ba9b-f6ec-2e49-b930-0c8fe920cb73': 2  // Touch ID
        },
        attestationBonus: {
          'basic': 0,
          'self': 2,
          'attestation_ca': 5,
          'anonca': 3
        }
      },
      upload: {
        base: 5,
        c2paBonus: { min: 3, max: 8 }
      },
      anchoring: { bonus: 10 },
      // Risk flag penalties (interpretation of evidence)
      // Negative values = penalties, positive = boosts
      riskPenalties: {
        'initial_c2pa_missing': -5,
        'device_unverified': -2,
        'duplicate_detected': -3,
        'user_unauthenticated': -2,
        'provenance_incomplete': -3,
        'untrusted_signer': -4,
        'editing_unknown': -1,
        'extensive_editing': -2,
        'major_edits_detected': -1,
        'minor_edits_detected': 0,
        'unknown_tool_used': -1,
        'device_signature_invalid': -3,
        'device_signing_change': -1,
        'new_device_high_velocity': -3,
        'location_mismatch': -2,
        'no_endorsements': 0,
        'tier1_endorsement': 15,
        'endorsement_verified': 5,
        'ai_generated_high_confidence': -3,
        'ai_generated_moderate_confidence': -1,
        'high_velocity_upload': -2,
      }
    };
  }

  calculatePresenceTrustPoints(): number {
    // TODO: Integrate Anti-Farming checks here (Step 1 & 2 from legacy)
    // For now, we assume valid session if it reached here
    return this.policy.presence.base;
  }

  /**
   * Calculate device binding trust boost based on verifiable facts
   * Story 4.2: Policy-driven scoring (not embedded in credentials)
   * Typical range: 10-24 points
   */
  calculateDeviceBindingTrustBoost(params: DeviceBindingTrustParams): number {
    if (!params.attestationType) {
      return 0; // No device binding evidence
    }

    let boost = this.policy.deviceBinding.base; // Base: 15 points
    
    // Attestation quality bonus
    if (params.attestationType === 'attestation_ca') {
      boost += 5;
    } else if (params.attestationType === 'basic') {
      boost += 2;
    } else if (params.attestationType === 'anonca') {
      boost += 1;
    }
    
    // Secure device bonus (AAGUID mapping in policy config)
    if (params.aaguid && this.policy.deviceBinding.aaguidBonus[params.aaguid]) {
      boost += this.policy.deviceBinding.aaguidBonus[params.aaguid];
    }
    
    // Non-backed-up bonus (stronger security)
    if (params.backedUp === false) {
      boost += 2;
    }
    
    // Continuity bonus (same device key over time)
    if (params.continuity) {
      boost += 2;
    }
    
    return boost; // Typical range: 10-24 points
  }

  /**
   * @deprecated Use calculateDeviceBindingTrustBoost instead
   */
  calculateDeviceBindingTrustPoints(params: DeviceBindingTrustParams): number {
    return this.calculateDeviceBindingTrustBoost(params);
  }

  calculateUploadTrustPoints(params: UploadTrustParams): number {
    let points = this.policy.upload.base;
    if (params.hasPerceptualHash) points += 2;
    if (params.hasC2PA) points += 3; // Base C2PA bonus
    return points;
  }

  /**
   * Calculate contextual trust adjustment based on history signals
   * Story 4.4: History Signal Extraction
   * 
   * Uses neutral, factual history signals to make local, contextual adjustments.
   * This is NOT a reputation score - it's a policy-driven adjustment based on
   * entity lifecycle events.
   */
  calculateHistorySignalAdjustment(params: HistorySignalsParams): number {
    let adjustment = 0;

    // Entity age signal (older entities show more stability)
    if (params.accountAgeDays > 365) {
      adjustment += 5;  // 1+ year old account
    } else if (params.accountAgeDays > 90) {
      adjustment += 2;  // 3+ months old account
    }

    // Activity volume signals (verified activity shows engagement)
    if (params.verifiedUploads > 10) {
      adjustment += 3;  // Multiple verified uploads
    } else if (params.verifiedUploads > 0) {
      adjustment += 1;  // At least one verified upload
    }

    // Prior risk events (recent high-severity events reduce trust)
    if (params.lastHighSeverityEventAt) {
      const daysSinceEvent = this.daysSince(params.lastHighSeverityEventAt);
      if (daysSinceEvent < 7) {
        adjustment -= 5;  // Recent high-severity event
      } else if (daysSinceEvent < 30) {
        adjustment -= 2;  // Recent but not immediate
      }
    }

    // Device binding credential (shows identity commitment)
    if (params.hasDeviceBindingCredential) {
      adjustment += 2;
    }

    // Device continuity (same device over time shows stability)
    if (params.deviceContinuityCount > 5) {
      adjustment += 2;  // Consistent device usage
    }

    // Velocity signals (very high velocity can be suspicious)
    if (params.velocityBuckets.hour > 20) {
      adjustment -= 3;  // Extremely high hourly velocity
    } else if (params.velocityBuckets.day > 50) {
      adjustment -= 2;  // Very high daily velocity
    }

    // Endorsement signals (from VECs - Verifiable Endorsement Credentials)
    if (params.endorsementTiers) {
      // Tier 1 TAO endorsements are highly valuable
      const tier1Min = this.getBucketMin(params.endorsementTiers.tier1);
      if (tier1Min > 0) {
        adjustment += 10;  // Tier 1 TAO endorsement
      }
      // Tier 2 endorsements show community trust
      const tier2Min = this.getBucketMin(params.endorsementTiers.tier2);
      if (tier2Min > 0) {
        adjustment += 3;
      }
      // Recent endorsements show active trust relationships
      if (params.recentEndorsementsReceived) {
        const recentMin = this.getBucketMin(params.recentEndorsementsReceived);
        if (recentMin > 0) {
          adjustment += 2;
        }
      }
    }

    return adjustment;
  }

  /**
   * Calculate days since a given ISO date string
   */
  private daysSince(isoDate: string): number {
    const date = new Date(isoDate);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    return Math.floor(diffMs / (1000 * 60 * 60 * 24));
  }

  /**
   * Get minimum value from bucket for calculations
   */
  private getBucketMin(bucket: EndorsementBucket): number {
    return getBucketMin(bucket);
  }

  /**
   * Check if a signer is trusted according to registry context
   * Falls back to default policy if no registry context is provided
   */
  async isTrustedSigner(signerName: string): Promise<boolean> {
    if (!this.registryContext?.registryService || !this.registryContext.ownerDid) {
      // Fallback to default behavior (no registry context)
      return false;
    }

    // Check if signer exists in issuer registry
    if (this.registryContext.issuerRegistryId) {
      const entries = await this.registryContext.registryService.getEntries(
        this.registryContext.issuerRegistryId
      );
      return entries.some(entry => 
        entry.subjectDid === signerName || 
        entry.metadata?.name === signerName ||
        entry.metadata?.organization === signerName
      );
    }

    // Check by type if no specific registry ID
    return await this.registryContext.registryService.isSubjectInRegistry(
      this.registryContext.ownerDid,
      'issuer',
      signerName
    );
  }

  /**
   * Load trusted signers from registry
   * Returns array of signer identifiers (DIDs or names)
   */
  async loadTrustedSigners(): Promise<string[]> {
    if (!this.registryContext?.registryService || !this.registryContext.ownerDid) {
      return [];
    }

    if (this.registryContext.issuerRegistryId) {
      const entries = await this.registryContext.registryService.getEntries(
        this.registryContext.issuerRegistryId
      );
      return entries.map(entry => 
        entry.subjectDid || 
        (entry.metadata?.name as string) || 
        (entry.metadata?.organization as string) || 
        ''
      ).filter(Boolean);
    }

    // Fallback: try to find issuer registries by type
    // This would require additional methods on RegistryService
    return [];
  }

  /**
   * Set registry context (for dynamic policy loading)
   */
  setRegistryContext(context: RegistryContext): void {
    this.registryContext = context;
  }

  /**
   * Calculate total risk penalty based on active flags
   * This applies the policy's interpretation of evidence flags
   */
  calculateRiskPenalty(flags: Array<{ flagId: string }>): number {
    let totalPenalty = 0;
    for (const flag of flags) {
      const penalty = this.policy.riskPenalties[flag.flagId] || 0;
      totalPenalty += penalty;
    }
    return totalPenalty;
  }

  validateTrustPolicy(policy: TrustPolicy): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];
    if (policy.presence.base < 0) errors.push('Presence base < 0');
    if (policy.deviceBinding.base < 0) errors.push('Device binding base < 0');
    if (policy.upload.base < 0) errors.push('Upload base < 0');
    if (policy.upload.c2paBonus.min > policy.upload.c2paBonus.max) {
      errors.push('C2PA bonus min must be <= max');
    }
    if (policy.anchoring.bonus < 0) errors.push('Anchoring bonus < 0');
    // Note: riskPenalties can be negative (penalties) or positive (boosts)
    return { isValid: errors.length === 0, errors };
  }
}

