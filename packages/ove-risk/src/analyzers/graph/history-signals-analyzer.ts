import { RiskFlag } from '@ove/schemas';
import type { AssetMetadata } from '../../types/metadata.js';

/**
 * Privacy-preserving endorsement bucket
 * Instead of exact counts, use ranges to protect privacy
 */
export type EndorsementBucket = 
  | { type: 'exact'; value: number }  // For small numbers (0-5), exact is fine
  | { type: 'range'; min: number; max: number }  // For ranges (e.g., 6-10, 11-50)
  | { type: 'over'; min: number };  // For large numbers (e.g., "over 100")

/**
 * Convert exact count to privacy-preserving bucket
 */
function bucketEndorsementCount(count: number): EndorsementBucket {
  if (count === 0) {
    return { type: 'exact', value: 0 };
  } else if (count <= 5) {
    return { type: 'exact', value: count };
  } else if (count <= 10) {
    return { type: 'range', min: 6, max: 10 };
  } else if (count <= 50) {
    return { type: 'range', min: 11, max: 50 };
  } else if (count <= 100) {
    return { type: 'range', min: 51, max: 100 };
  } else {
    return { type: 'over', min: 100 };
  }
}


/**
 * History Signals - Neutral, factual, event-driven data points
 * about an entity's lifecycle in the OV ecosystem.
 * 
 * These are NOT reputation scores or social judgments.
 * They are verifiable facts about entity lifecycle events.
 */
export interface HistorySignals {
  // Entity Age
  accountAgeDays: number;

  // Activity Volume
  totalUploads: number;
  verifiedUploads: number;  // Uploads with C2PA or device proof
  
  // Endorsement History (from VECs - Verifiable Endorsement Credentials)
  // Privacy-preserving: Uses buckets/ranges instead of exact counts
  totalEndorsementsGiven: EndorsementBucket;
  totalEndorsementsReceived: EndorsementBucket;
  recentEndorsementsReceived: EndorsementBucket;  // Last 30 days
  recentEndorsementsGiven: EndorsementBucket;  // Last 30 days
  lastEndorsementReceivedAt?: string;  // ISO date
  lastEndorsementGivenAt?: string;  // ISO date
  endorsementTiers?: {
    tier1: EndorsementBucket;  // Tier 1 TAO endorsements received
    tier2: EndorsementBucket;  // Tier 2 endorsements received
    tier3: EndorsementBucket;  // Tier 3 endorsements received
  };

  // Prior Risk History (event-driven facts, not judgments)
  priorRiskEvents: number;
  lastRiskEventAt?: string;  // ISO date
  lastHighSeverityEventAt?: string;  // ISO date

  // Credential History (timeline of identity/device binding)
  hasVerifiedPersonCredential: boolean;
  hasDeviceBindingCredential: boolean;
  hasProofOfPresenceCredential: boolean;

  // Continuity / Stability (behavioral patterns)
  deviceContinuityCount: number;  // # of uploads from same device key
  deviceChangesLast30Days: number;
  locationChangesLast30Days: number;
  velocityBuckets: {
    hour: number;
    day: number;
    week: number;
  };
}

/**
 * History Signals Analyzer
 * Story 4.4: History Signal Extraction (Entity Lifecycle Signals)
 * 
 * Extracts neutral, factual history signals about an entity's lifecycle.
 * These signals are used by TrustPolicyEngine for contextual risk adjustments,
 * but are never stored as reputation scores or social judgments.
 */
export class HistorySignalsAnalyzer {
  /**
   * Extract history signals for an entity
   * 
   * @param entityDid - The DID of the entity
   * @param metadata - Current upload metadata
   * @param context - Analysis context with entity history data
   */
  async extractSignals(
    entityDid: string,
    metadata: AssetMetadata,
    context?: {
      entityCreatedAt?: string;  // ISO date when entity was created
      uploadHistory?: Array<{
        timestamp: string;
        hasC2PA: boolean;
        hasDeviceProof: boolean;
        riskFlags: RiskFlag[];
        deviceKey?: string;
        location?: { latitude: number; longitude: number };
      }>;
      credentials?: {
        hasVerifiedPersonCredential: boolean;
        hasDeviceBindingCredential: boolean;
        hasProofOfPresenceCredential: boolean;
      };
      endorsements?: {
        given: Array<{
          timestamp: string;
          endorsedDid: string;
          relationshipCredentialId?: string;
        }>;
        received: Array<{
          timestamp: string;
          endorserDid: string;
          relationshipCredentialId?: string;
          endorserTier?: 'Tier1' | 'Tier2' | 'Tier3';
          endorsementClaims?: Array<{
            type: 'FormalClaim' | 'FreeForm';
            claimType: string;
            value: unknown;
          }>;
        }>;
      };
    }
  ): Promise<HistorySignals> {
    const now = new Date();
    const signals: HistorySignals = {
      // Entity Age
      accountAgeDays: this.calculateAccountAge(context?.entityCreatedAt, now),

      // Activity Volume
      totalUploads: context?.uploadHistory?.length || 0,
      verifiedUploads: this.countVerifiedUploads(context?.uploadHistory),
      
      // Endorsement History (from VECs) - Privacy-preserving buckets
      totalEndorsementsGiven: bucketEndorsementCount(
        context?.endorsements?.given?.length || 0
      ),
      totalEndorsementsReceived: bucketEndorsementCount(
        context?.endorsements?.received?.length || 0
      ),
      recentEndorsementsReceived: bucketEndorsementCount(
        this.countRecentEndorsements(context?.endorsements?.received, 30)
      ),
      recentEndorsementsGiven: bucketEndorsementCount(
        this.countRecentEndorsements(context?.endorsements?.given, 30)
      ),
      lastEndorsementReceivedAt: this.getLastEndorsementDate(
        context?.endorsements?.received
      ),
      lastEndorsementGivenAt: this.getLastEndorsementDate(
        context?.endorsements?.given
      ),
      endorsementTiers: this.calculateEndorsementTiers(
        context?.endorsements?.received
      ),

      // Prior Risk History
      priorRiskEvents: this.countPriorRiskEvents(context?.uploadHistory),
      lastRiskEventAt: this.getLastRiskEventDate(context?.uploadHistory),
      lastHighSeverityEventAt: this.getLastHighSeverityEventDate(context?.uploadHistory),

      // Credential History
      hasVerifiedPersonCredential: context?.credentials?.hasVerifiedPersonCredential || false,
      hasDeviceBindingCredential: context?.credentials?.hasDeviceBindingCredential || false,
      hasProofOfPresenceCredential: context?.credentials?.hasProofOfPresenceCredential || false,

      // Continuity / Stability
      deviceContinuityCount: this.calculateDeviceContinuity(
        metadata.previousDeviceKey,
        context?.uploadHistory
      ),
      deviceChangesLast30Days: this.countDeviceChangesLast30Days(context?.uploadHistory),
      locationChangesLast30Days: this.countLocationChangesLast30Days(context?.uploadHistory),
      velocityBuckets: this.calculateVelocityBuckets(context?.uploadHistory, now)
    };

    return signals;
  }

  /**
   * Calculate account age in days
   */
  private calculateAccountAge(entityCreatedAt: string | undefined, now: Date): number {
    if (!entityCreatedAt) return 0;
    const created = new Date(entityCreatedAt);
    const diffMs = now.getTime() - created.getTime();
    return Math.floor(diffMs / (1000 * 60 * 60 * 24));
  }

  /**
   * Count verified uploads (those with C2PA or device proof)
   */
  private countVerifiedUploads(
    uploadHistory: Array<{ hasC2PA: boolean; hasDeviceProof: boolean }> | undefined
  ): number {
    if (!uploadHistory) return 0;
    return uploadHistory.filter(
      upload => upload.hasC2PA || upload.hasDeviceProof
    ).length;
  }

  /**
   * Count prior risk events (factual count, not judgment)
   */
  private countPriorRiskEvents(
    uploadHistory: Array<{ riskFlags: RiskFlag[] }> | undefined
  ): number {
    if (!uploadHistory) return 0;
    return uploadHistory.reduce((count, upload) => {
      return count + upload.riskFlags.length;
    }, 0);
  }

  /**
   * Get date of last risk event
   */
  private getLastRiskEventDate(
    uploadHistory: Array<{ timestamp: string; riskFlags: RiskFlag[] }> | undefined
  ): string | undefined {
    if (!uploadHistory) return undefined;
    
    const eventsWithFlags = uploadHistory
      .filter(upload => upload.riskFlags.length > 0)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    
    return eventsWithFlags[0]?.timestamp;
  }

  /**
   * Get date of last high-severity risk event
   */
  private getLastHighSeverityEventDate(
    uploadHistory: Array<{ timestamp: string; riskFlags: RiskFlag[] }> | undefined
  ): string | undefined {
    if (!uploadHistory) return undefined;
    
    const highSeverityEvents = uploadHistory
      .filter(upload => 
        upload.riskFlags.some(flag => 
          flag.severity === 'critical' || flag.severity === 'warning'
        )
      )
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    
    return highSeverityEvents[0]?.timestamp;
  }

  /**
   * Calculate device continuity count
   */
  private calculateDeviceContinuity(
    previousDeviceKey: string | undefined,
    uploadHistory: Array<{ deviceKey?: string }> | undefined
  ): number {
    if (!previousDeviceKey || !uploadHistory) return 0;
    
    // Count consecutive uploads with same device key
    let continuity = 0;
    for (let i = uploadHistory.length - 1; i >= 0; i--) {
      if (uploadHistory[i].deviceKey === previousDeviceKey) {
        continuity++;
      } else {
        break;
      }
    }
    return continuity;
  }

  /**
   * Count device changes in last 30 days
   */
  private countDeviceChangesLast30Days(
    uploadHistory: Array<{ timestamp: string; deviceKey?: string }> | undefined
  ): number {
    if (!uploadHistory) return 0;
    
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const recentUploads = uploadHistory.filter(
      upload => new Date(upload.timestamp) >= thirtyDaysAgo
    );
    
    const deviceKeys = new Set(
      recentUploads
        .map(upload => upload.deviceKey)
        .filter((key): key is string => !!key)
    );
    
    return Math.max(0, deviceKeys.size - 1);  // -1 because first device isn't a "change"
  }

  /**
   * Count location changes in last 30 days
   */
  private countLocationChangesLast30Days(
    uploadHistory: Array<{ timestamp: string; location?: { latitude: number; longitude: number } }> | undefined
  ): number {
    if (!uploadHistory) return 0;
    
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const recentUploads = uploadHistory
      .filter(upload => new Date(upload.timestamp) >= thirtyDaysAgo)
      .filter(upload => upload.location)
      .map(upload => upload.location!);
    
    if (recentUploads.length < 2) return 0;
    
    // Count distinct locations (simple distance-based check)
    let changes = 0;
    for (let i = 1; i < recentUploads.length; i++) {
      const distance = this.calculateDistance(recentUploads[i - 1], recentUploads[i]);
      if (distance > 100) {  // > 100km = different location
        changes++;
      }
    }
    
    return changes;
  }

  /**
   * Calculate velocity buckets (uploads per hour/day/week)
   */
  private calculateVelocityBuckets(
    uploadHistory: Array<{ timestamp: string }> | undefined,
    now: Date
  ): { hour: number; day: number; week: number } {
    if (!uploadHistory) return { hour: 0, day: 0, week: 0 };
    
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    
    return {
      hour: uploadHistory.filter(u => new Date(u.timestamp) >= oneHourAgo).length,
      day: uploadHistory.filter(u => new Date(u.timestamp) >= oneDayAgo).length,
      week: uploadHistory.filter(u => new Date(u.timestamp) >= oneWeekAgo).length
    };
  }

  /**
   * Calculate distance between two coordinates (Haversine formula)
   */
  private calculateDistance(
    coord1: { latitude: number; longitude: number },
    coord2: { latitude: number; longitude: number }
  ): number {
    const R = 6371; // Earth's radius in km
    const dLat = this.degreesToRadians(coord2.latitude - coord1.latitude);
    const dLon = this.degreesToRadians(coord2.longitude - coord1.longitude);
    
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.degreesToRadians(coord1.latitude)) * 
      Math.cos(this.degreesToRadians(coord2.latitude)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private degreesToRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  /**
   * Count recent endorsements (within specified days)
   */
  private countRecentEndorsements(
    endorsements: Array<{ timestamp: string }> | undefined,
    days: number
  ): number {
    if (!endorsements) return 0;
    
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);
    
    return endorsements.filter(
      endorsement => new Date(endorsement.timestamp) >= cutoffDate
    ).length;
  }

  /**
   * Get date of last endorsement
   */
  private getLastEndorsementDate(
    endorsements: Array<{ timestamp: string }> | undefined
  ): string | undefined {
    if (!endorsements || endorsements.length === 0) return undefined;
    
    const sorted = [...endorsements].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    
    return sorted[0].timestamp;
  }

  /**
   * Calculate endorsement tiers (Tier 1 TAO, Tier 2, Tier 3)
   * Returns privacy-preserving buckets
   */
  private calculateEndorsementTiers(
    endorsementsReceived: Array<{ endorserTier?: 'Tier1' | 'Tier2' | 'Tier3' }> | undefined
  ): { tier1: EndorsementBucket; tier2: EndorsementBucket; tier3: EndorsementBucket } {
    if (!endorsementsReceived) {
      return {
        tier1: { type: 'exact', value: 0 },
        tier2: { type: 'exact', value: 0 },
        tier3: { type: 'exact', value: 0 }
      };
    }

    return {
      tier1: bucketEndorsementCount(
        endorsementsReceived.filter(e => e.endorserTier === 'Tier1').length
      ),
      tier2: bucketEndorsementCount(
        endorsementsReceived.filter(e => e.endorserTier === 'Tier2').length
      ),
      tier3: bucketEndorsementCount(
        endorsementsReceived.filter(e => e.endorserTier === 'Tier3' || !e.endorserTier).length
      )
    };
  }
}

