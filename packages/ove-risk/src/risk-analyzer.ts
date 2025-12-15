import { RiskFlag } from '@ove/schemas';
import type { C2paManifestResult } from '@ove/c2pa';
import type { AssetMetadata } from './types/metadata.js';
import { TrustPolicyEngine } from './trust-policy.js';
import { ExifIpAnalyzer } from './analyzers/metadata/exif-ip-analyzer.js';
import { DeviceAuthenticationAnalyzer, type DeviceAnalysisContext } from './analyzers/device/device-authentication-analyzer.js';
import { HistorySignalsAnalyzer, type HistorySignals } from './analyzers/graph/history-signals-analyzer.js';
import { EndorsementAnalyzer } from './analyzers/graph/endorsement-analyzer.js';
import { DeepfakeAnalyzer } from './analyzers/ml/deepfake-analyzer.js';
import { DuplicateDetectionAnalyzer } from './analyzers/integrity/duplicate-detection-analyzer.js';
import { CheqdStudioClient } from '@ove/studio-client';

// Trusted signers list (default fallback)
const DEFAULT_TRUSTED_SIGNERS = new Set([
  'Adobe Inc.',
  'Adobe Systems Incorporated',
  // Add more trusted CAs/signers as needed
]);

/**
 * Analysis context for enhanced risk analysis
 */
export interface GovernanceContext {
  ownerDid?: string;  // DID of the user/tenant whose registries to use
  issuerRegistryId?: string;  // Specific registry ID for issuer checks
  keyRegistryId?: string;  // Specific registry ID for key checks
  registryService?: {
    isSubjectInRegistry(ownerDid: string, registryType: string, subjectDid: string): Promise<boolean>;
    getEntries(registryId: string): Promise<Array<{ subjectDid: string; metadata?: Record<string, unknown> }>>;
  };
}

export interface AnalysisContext {
  velocity?: number;  // uploads per minute (from rate limiter)
  ipAnomaly?: boolean;
  knownDeviceKeys?: Set<string>;  // previously seen device keys for this DID
  subjectDid?: string;  // DID of the uploader (for endorsement checks)
  veramoAgent?: unknown;  // Veramo agent for credential queries
  pluginManager?: unknown;  // Plugin manager for ML services
  assetBuffer?: Buffer;  // Asset buffer for ML analysis
  assetHash?: string;  // SHA-256 hash of the asset (for duplicate detection)
  trustStore?: {  // Trust store for duplicate detection queries
    getRecord(hash: string): Promise<{ assetHash: string; metadata?: Record<string, unknown>; c2paSummary?: Record<string, unknown> } | null>;
    findSimilarByPHash(pHash: string, threshold: number): Promise<Array<{ assetHash: string; metadata?: Record<string, unknown> }>>;
  };
  governanceContext?: GovernanceContext;  // Registry context for dynamic trust checking
  // History signal context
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

/**
 * Enhanced risk analysis result
 */
export interface RiskAnalysis {
  flags: RiskFlag[];
  trustScore: number;
  signals: {
    deviceProof?: {
      verified: boolean;
      deviceType: string | null;
      attestationType: string | null;
      aaguid: string | null;
      backedUp: boolean | null;
      continuity: boolean | null;
    };
    historySignals?: HistorySignals;
    endorsement?: {
      hasEndorsement: boolean;
      tier?: 'Tier1' | 'Tier2' | 'Tier3';
    };
  };
}

/**
 * Enhanced Risk Analyzer (ERR v2)
 * Integrates multiple signal analyzers for comprehensive risk assessment
 */
export class RiskAnalyzer {
  private exifIpAnalyzer: ExifIpAnalyzer;
  private deviceAnalyzer: DeviceAuthenticationAnalyzer;
  private historySignalsAnalyzer: HistorySignalsAnalyzer;
  private endorsementAnalyzer: EndorsementAnalyzer;
  private deepfakeAnalyzer: DeepfakeAnalyzer;
  private duplicateAnalyzer: DuplicateDetectionAnalyzer;
  private trustPolicy: TrustPolicyEngine;
  private trustedSigners: Set<string>;
  private studioClient?: CheqdStudioClient;

  constructor(trustPolicy?: TrustPolicyEngine, trustedSigners?: string[], studioClient?: CheqdStudioClient) {
    this.trustPolicy = trustPolicy || new TrustPolicyEngine();
    // GOV-01: Allow dynamic injection of trusted signers (fallback for backward compatibility)
    this.trustedSigners = trustedSigners ? new Set(trustedSigners) : DEFAULT_TRUSTED_SIGNERS;
    this.studioClient = studioClient;
    this.exifIpAnalyzer = new ExifIpAnalyzer();
    this.deviceAnalyzer = new DeviceAuthenticationAnalyzer();
    this.historySignalsAnalyzer = new HistorySignalsAnalyzer();
    this.endorsementAnalyzer = new EndorsementAnalyzer();
    this.deepfakeAnalyzer = new DeepfakeAnalyzer();
    this.duplicateAnalyzer = new DuplicateDetectionAnalyzer();
    
    // Initialize trust list async
    this.refreshTrustList().catch(console.error);
  }

  /**
   * Update governance context for dynamic registry-based trust checking
   */
  setGovernanceContext(context: GovernanceContext): void {
    if (context.registryService && context.ownerDid) {
      this.trustPolicy.setRegistryContext({
        registryService: context.registryService,
        ownerDid: context.ownerDid,
        issuerRegistryId: context.issuerRegistryId,
        keyRegistryId: context.keyRegistryId,
      });
    }
  }

  /**
   * Refresh trust list from external source (Studio/Chain)
   */
  async refreshTrustList() {
    if (this.studioClient) {
      try {
        const dids = await this.studioClient.getTrustList('trusted-signers');
        if (dids && dids.length > 0) {
          // Add fetched DIDs/Names to the trusted set
          dids.forEach(did => this.trustedSigners.add(did));
        }
      } catch (e) {
        console.warn('Failed to refresh trust list from Studio', e);
      }
    }
  }

  /**
   * Enhanced analyze method with multi-signal model
   * Story 4: Enhanced Risk Engine (ERR v2)
   */
  async analyze(
    metadata: AssetMetadata,
    c2paInfo: C2paManifestResult | null,
    context?: AnalysisContext
  ): Promise<RiskAnalysis> {
    const flags: RiskFlag[] = [];
    let trustScore = 0;
    
    // Initialize signals object early
    const signals: RiskAnalysis['signals'] = {
      deviceProof: {
        verified: false,
        deviceType: null,
        attestationType: null,
        aaguid: null,
        backedUp: null,
        continuity: null
      }
    };

    // 1. C2PA Analysis (existing logic)
    const c2paFlags = await this.analyzeC2PA(metadata, c2paInfo, context);
    flags.push(...c2paFlags);

    // 2. EXIF/IP Mismatch Detection (Story 4.1)
    const exifIpFlags = await this.exifIpAnalyzer.analyze(metadata);
    flags.push(...exifIpFlags);

    // 2b. Duplicate Detection (5 evidence-based methods)
    if (context?.assetHash) {
      const duplicateResult = await this.duplicateAnalyzer.analyze(
        context.assetHash,
        metadata,
        c2paInfo,
        {
          trustStore: context.trustStore,
          veramoAgent: context.veramoAgent
        }
      );
      flags.push(...duplicateResult.flags);
    }

    // 3. Device Authentication Analysis (Story 4.2)
    const deviceContext: DeviceAnalysisContext = {
      velocity: context?.velocity,
      ipAnomaly: context?.ipAnomaly,
      accountAge: context?.entityCreatedAt 
        ? Math.floor((Date.now() - new Date(context.entityCreatedAt).getTime()) / (1000 * 60 * 60 * 24))
        : undefined,
      knownDeviceKeys: context?.knownDeviceKeys
    };
    const deviceAnalysis = await this.deviceAnalyzer.analyze(metadata, deviceContext);
    flags.push(...deviceAnalysis.flags);

    // Update device proof signals
    signals.deviceProof = {
      verified: deviceAnalysis.deviceProofVerified,
      deviceType: deviceAnalysis.deviceType,
      attestationType: deviceAnalysis.attestationType,
      aaguid: deviceAnalysis.aaguid,
      backedUp: deviceAnalysis.backedUp,
      continuity: deviceAnalysis.deviceContinuity
    };

    // Calculate device trust boost using policy engine
    if (deviceAnalysis.deviceProofVerified && deviceAnalysis.attestationType) {
      const deviceTrustBoost = this.trustPolicy.calculateDeviceBindingTrustBoost({
        aaguid: deviceAnalysis.aaguid || undefined,
        attestationType: deviceAnalysis.attestationType,
        backedUp: deviceAnalysis.backedUp ?? undefined,
        deviceType: deviceAnalysis.deviceType || undefined,
        continuity: deviceAnalysis.deviceContinuity ?? false
      });
      trustScore += deviceTrustBoost;
    }

    // 4. History Signal Extraction (Story 4.4)
    if (context?.subjectDid) {
      const historySignals = await this.historySignalsAnalyzer.extractSignals(
        context.subjectDid,
        metadata,
        {
          entityCreatedAt: context.entityCreatedAt,
          uploadHistory: context.uploadHistory,
          credentials: context.credentials,
          endorsements: context.endorsements
        }
      );

      // Use history signals for contextual trust adjustment (not reputation score)
      const historyAdjustment = this.trustPolicy.calculateHistorySignalAdjustment({
        accountAgeDays: historySignals.accountAgeDays,
        totalUploads: historySignals.totalUploads,
        verifiedUploads: historySignals.verifiedUploads,
        priorRiskEvents: historySignals.priorRiskEvents,
        lastHighSeverityEventAt: historySignals.lastHighSeverityEventAt,
        hasDeviceBindingCredential: historySignals.hasDeviceBindingCredential,
        deviceContinuityCount: historySignals.deviceContinuityCount,
        velocityBuckets: historySignals.velocityBuckets,
        endorsementTiers: historySignals.endorsementTiers,
        recentEndorsementsReceived: historySignals.recentEndorsementsReceived
      });
      trustScore += historyAdjustment;

      // Store history signals in analysis result
      signals.historySignals = historySignals;
    }

    // 5. Endorsement Verification (Story 4.5)
    if (context?.subjectDid) {
      const endorsementResult = await this.endorsementAnalyzer.analyze(
        context.subjectDid,
        context.veramoAgent
      );
      flags.push(...endorsementResult.flags);
      trustScore += endorsementResult.trustBoost;
    }

    // 6. Deepfake Detection (Story 4.6)
    if (context?.assetBuffer && metadata.mimeType) {
      const deepfakeFlags = await this.deepfakeAnalyzer.analyze(
        context.assetBuffer,
        metadata.mimeType,
        context.pluginManager
      );
      flags.push(...deepfakeFlags);
    }

    // 7. Velocity Check (Story 4.3) - flag from rate limiter
    if (context?.velocity && context.velocity > 10) {
      flags.push({
        flagId: 'high_velocity_upload',
        severity: 'warning',
        category: 'identity',
        scope: 'public',
        details: `High upload velocity detected: ${context.velocity} uploads/minute`,
        metadata: {
          count: context.velocity,
          period: '1 minute',
          threshold: 10
        }
      });
    }

    // 8. Apply risk flag penalties/boosts from policy
    // This interprets the evidence flags according to the policy configuration
    const riskPenalty = this.trustPolicy.calculateRiskPenalty(flags);
    trustScore += riskPenalty;

    return {
      flags,
      trustScore,
      signals
    };
  }


  /**
   * C2PA analysis (existing logic)
   */
  private async analyzeC2PA(
    metadata: AssetMetadata, 
    c2paInfo: C2paManifestResult | null,
    context?: AnalysisContext
  ): Promise<RiskFlag[]> {
    const flags: RiskFlag[] = [];

    // Basic check: manifest presence
    if (!c2paInfo || !c2paInfo.hasManifest) {
      flags.push({
        flagId: 'initial_c2pa_missing',
        severity: 'warning',
        category: 'provenance',
        scope: 'public',
        details: 'No C2PA manifest detected - content was never signed with C2PA.',
        metadata: {
          found: false,
          scanPerformed: true
        }
      });
      // Early return - can't analyze C2PA data if no manifest
      // Note: Device proof checking is handled by DeviceAuthenticationAnalyzer
      // No need to duplicate the check here
      return flags;
    }

    // Compound Flag 1: Provenance Quality Assessment
    const provenanceQuality = await this.assessProvenanceQuality(c2paInfo, context?.governanceContext);
    if (provenanceQuality) {
      flags.push(provenanceQuality);
    }

    // Compound Flag 2: Editing History Assessment
    const editingAssessment = this.assessEditingHistory(c2paInfo.actions || []);
    if (editingAssessment) {
      flags.push(editingAssessment);
    }

    // Compound Flag 3: Tool Usage Detection
    const toolUsage = this.detectToolUsage(c2paInfo.claimGenerator);
    if (toolUsage) {
      flags.push(toolUsage);
    }

    // Compound Flag 4: AI Generation Detection (from C2PA digitalSourceType)
    // Check both current manifest actions and ingredient manifest actions (previous manifests)
    const currentActions = c2paInfo.actions || [];
    const ingredientActions = c2paInfo.ingredientActions || [];
    const allActions = [...currentActions, ...ingredientActions];
    const aiFlags = this.detectAIGeneration(allActions, ingredientActions.length > 0);
    flags.push(...aiFlags);

    // Device attestation checking is handled by DeviceAuthenticationAnalyzer
    // No need to duplicate the check here

    return flags;
  }

  /**
   * Assess provenance quality based on C2PA signature and signer info.
   * Uses registry-based trust checking if governance context is available.
   */
  private async assessProvenanceQuality(
    c2paInfo: C2paManifestResult,
    governanceContext?: GovernanceContext
  ): Promise<RiskFlag | null> {
    const signer = c2paInfo.signerInfo?.organization || c2paInfo.signatureInfo?.issuer;
    
    if (!signer) {
      return {
        flagId: 'provenance_incomplete',
        severity: 'warning',
        category: 'provenance',
        scope: 'public',
        details: 'C2PA manifest present but signer information missing.',
        metadata: {
          signerPresent: false,
          organization: null
        }
      };
    }

    // Check registry-based trust if governance context is provided
    if (governanceContext?.registryService && governanceContext.ownerDid) {
      const isTrusted = await this.trustPolicy.isTrustedSigner(signer);
      if (!isTrusted) {
        return {
          flagId: 'untrusted_signer',
          severity: 'warning',
          category: 'provenance',
          scope: 'public',
          details: `Content signed by "${signer}" which is not in the trusted signer registry.`,
          metadata: {
            signerName: signer,
            registryChecked: true,
            found: false
          }
        };
      }
      return null;
    }

    // Fallback to hardcoded list (backward compatibility)
    const isTrusted = this.trustedSigners.has(signer);
    if (!isTrusted) {
      return {
        flagId: 'untrusted_signer',
        severity: 'warning',
        category: 'provenance',
        scope: 'public',
        details: `Content signed by "${signer}" which is not in the trusted signer list.`,
        metadata: {
          signerName: signer,
          registryChecked: false, // Using hardcoded list, not registry
          found: false
        }
      };
    }

    return null;
  }

  /**
   * Assess editing history based on C2PA actions array.
   */
  private assessEditingHistory(actions: Array<{ action?: string; softwareAgent?: string; [key: string]: unknown }>): RiskFlag | null {
    if (actions.length === 0) {
      return {
        flagId: 'editing_unknown',
        severity: 'info',
        category: 'integrity',
        scope: 'public',
        details: 'No editing actions recorded in C2PA manifest.',
        metadata: {
          actionCount: 0,
          actionsPresent: false
        }
      };
    }

    const actionTypes = new Set(actions.map(a => a.action).filter(Boolean));
    const editTypes = Array.from(actionTypes);
    const hasMajorEdits = actionTypes.has('c2pa.edited') || 
                          actionTypes.has('c2pa.created') ||
                          actionTypes.has('c2pa.transcoded');
    const hasMinorEdits = actionTypes.has('c2pa.cropped') || 
                          actionTypes.has('c2pa.orientation');
    const majorEditTypes = editTypes.filter(t => 
      t === 'c2pa.edited' || t === 'c2pa.created' || t === 'c2pa.transcoded'
    );

    if (actions.length > 5 || (hasMajorEdits && actions.length > 2)) {
      return {
        flagId: 'extensive_editing',
        severity: 'info',
        category: 'integrity',
        scope: 'public',
        details: `Content has undergone ${actions.length} editing operations.`,
        metadata: {
          editCount: actions.length,
          majorEditTypes: majorEditTypes
        }
      };
    } else if (hasMajorEdits) {
      return {
        flagId: 'major_edits_detected',
        severity: 'info',
        category: 'integrity',
        scope: 'public',
        details: 'Content has been significantly edited according to C2PA manifest.',
        metadata: {
          editTypes: editTypes,
          hasMajorEdits: true
        }
      };
    } else if (hasMinorEdits) {
      return {
        flagId: 'minor_edits_detected',
        severity: 'info',
        category: 'integrity',
        scope: 'public',
        details: 'Content has minor edits (crop, orientation) according to C2PA manifest.',
        metadata: {
          editTypes: editTypes,
          hasMinorEdits: true
        }
      };
    }

    return null;
  }

  /**
   * Detect tool usage from C2PA claimGenerator.
   */
  private detectToolUsage(claimGenerator?: string): RiskFlag | null {
    if (!claimGenerator) {
      return null;
    }

    const toolName = claimGenerator.split(' ')[0]?.toLowerCase() || '';
    const professionalTools = ['adobe_photoshop', 'adobe_lightroom', 'adobe_illustrator', 'adobe_premiere'];
    const isProfessional = professionalTools.some(tool => toolName.includes(tool));
    
    if (isProfessional) {
      return null;
    }

    if (toolName && !toolName.includes('adobe') && !toolName.includes('c2pa')) {
      return {
        flagId: 'unknown_tool_used',
        severity: 'info',
        category: 'provenance',
        scope: 'public',
        details: `Content created/edited with "${claimGenerator.split(' ')[0]}" (not a recognized professional tool).`,
        metadata: {
          claimGenerator: claimGenerator,
          inRecognizedList: false
        }
      };
    }

    return null;
  }

  /**
   * Detect AI generation from C2PA digitalSourceType in actions.
   * Checks for trainedAlgorithmicMedia and compositeWithTrainedAlgorithmicMedia.
   * Checks both current manifest actions and ingredient manifest actions (previous manifests).
   * @param actions - All actions from current and ingredient manifests
   * @param hasIngredients - Whether ingredient manifests were checked
   */
  private detectAIGeneration(
    actions: Array<{ action?: string; digitalSourceType?: string | string[]; digital_source_type?: string | string[]; softwareAgent?: string; [key: string]: unknown }>,
    hasIngredients: boolean = false
  ): RiskFlag[] {
    const flags: RiskFlag[] = [];

    if (!actions || actions.length === 0) {
      return flags;
    }

    // Check all actions (not just the first) to catch AI generation in any part of the chain
    let foundAIGenerated = false;
    let foundAIEdited = false;
    let aiGeneratedSource: string | undefined;
    let aiEditedSource: string | undefined;

    for (const action of actions) {
      const digitalSourceType = action?.digitalSourceType || action?.digital_source_type || '';
      
      // Check if it's a string or array (C2PA can have multiple types)
      const sourceTypes = Array.isArray(digitalSourceType) 
        ? digitalSourceType 
        : typeof digitalSourceType === 'string' 
          ? [digitalSourceType] 
          : [];

      // Check for AI-generated content
      const isAIGenerated = sourceTypes.some(type => 
        typeof type === 'string' && (
          type.includes('trainedAlgorithmicMedia') || 
          type === 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia'
        )
      );

      // Check for AI-edited content (composite with AI)
      const isAIEdited = sourceTypes.some(type => 
        typeof type === 'string' && (
          type.includes('compositeWithTrainedAlgorithmicMedia') ||
          type === 'http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia'
        )
      );

      if (isAIGenerated) {
        foundAIGenerated = true;
        // Find the actual URI for trainedAlgorithmicMedia
        const trainedUri = sourceTypes.find(type => 
          typeof type === 'string' && type.includes('trainedAlgorithmicMedia')
        ) || 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia';
        aiGeneratedSource = typeof trainedUri === 'string' ? trainedUri : undefined;
      } else if (isAIEdited) {
        foundAIEdited = true;
        // Find the actual URI for compositeWithTrainedAlgorithmicMedia
        const compositeUri = sourceTypes.find(type => 
          typeof type === 'string' && type.includes('compositeWithTrainedAlgorithmicMedia')
        ) || 'http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia';
        aiEditedSource = typeof compositeUri === 'string' ? compositeUri : undefined;
      }
    }

    // Create flags based on what we found
    if (foundAIGenerated) {
      flags.push({
        flagId: 'ai_generated_high_confidence',
        severity: 'warning',
        category: 'integrity',
        scope: 'public',
        details: 'AI-generated content declared in C2PA manifest or previous manifests (digitalSourceType: trainedAlgorithmicMedia). This flag is included in Evidence risk reports.',
        metadata: {
          isAIGenerated: true,
          confidence: 1.0, // C2PA declaration is definitive
          source: 'c2pa.digitalSourceType',
          iptcUri: aiGeneratedSource,
          checkedManifestChain: hasIngredients // Indicates we checked both current and ingredient manifests
        }
      });
    } else if (foundAIEdited) {
      flags.push({
        flagId: 'ai_generated_moderate_confidence',
        severity: 'info',
        category: 'integrity',
        scope: 'public',
        details: 'AI-edited content declared in C2PA manifest or previous manifests (digitalSourceType: compositeWithTrainedAlgorithmicMedia). This flag is included in Evidence risk reports.',
        metadata: {
          isAIGenerated: true,
          confidence: 0.7, // Composite suggests partial AI use
          source: 'c2pa.digitalSourceType',
          iptcUri: aiEditedSource,
          checkedManifestChain: hasIngredients // Indicates we checked both current and ingredient manifests
        }
      });
    }

    return flags;
  }
}
