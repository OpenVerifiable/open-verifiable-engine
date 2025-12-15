import { RiskFlag } from '@ove/schemas';
import type { AssetMetadata } from '../../types/metadata.js';

/**
 * Device analysis result - contains verifiable facts only
 * Scoring is delegated to TrustPolicyEngine
 */
export interface DeviceAnalysisResult {
  deviceProofVerified: boolean;
  deviceType: string | null;
  attestationType: string | null;
  aaguid: string | null;
  backedUp: boolean | null;
  deviceContinuity: boolean | null;  // true if same key as previous upload
  flags: RiskFlag[];
}

/**
 * Context for device analysis
 */
export interface DeviceAnalysisContext {
  velocity?: number;  // uploads per minute
  ipAnomaly?: boolean;
  accountAge?: number;  // days
  knownDeviceKeys?: Set<string>;  // previously seen device keys for this DID
}

/**
 * Device Authentication Analyzer
 * Story 4.2: Device Authentication & Fingerprinting
 * 
 * Analyzes device-bound cryptographic signing and attestation.
 * Returns verifiable facts only - scoring is done by TrustPolicyEngine.
 */
export class DeviceAuthenticationAnalyzer {
  /**
   * Analyze device-bound signing evidence
   * Returns verifiable facts only. Scoring is done by TrustPolicyEngine.
   */
  async analyze(
    metadata: AssetMetadata,
    context?: DeviceAnalysisContext
  ): Promise<DeviceAnalysisResult> {
    const result: DeviceAnalysisResult = {
      deviceProofVerified: false,
      deviceType: null,
      attestationType: null,
      aaguid: null,
      backedUp: null,
      deviceContinuity: null,
      flags: []
    };

    // Check for WebAuthn signature
    if (metadata.deviceSignature) {
      const verified = await this.verifyDeviceSignature(
        metadata.deviceSignature.publicKey,
        metadata.deviceSignature.signature,
        metadata.deviceSignature.challenge
      );

      if (verified) {
        result.deviceProofVerified = true;
      } else {
        result.flags.push({
          flagId: 'device_signature_invalid',
          severity: 'warning',
          category: 'identity',
          scope: 'public',
          details: 'Device signature verification failed',
          metadata: {
            verified: false,
            publicKeyPresent: !!metadata.deviceSignature.publicKey,
            challengePresent: !!metadata.deviceSignature.challenge
          }
        });
      }
    }

    // Check for device attestation
    if (metadata.deviceAttestation) {
      const attestation = metadata.deviceAttestation;
      result.deviceType = attestation.deviceType || null;
      result.attestationType = attestation.attestationType;
      result.aaguid = attestation.aaguid;
      result.backedUp = attestation.backedUp ?? null;
    }

    // Check for device continuity (same key over time)
    if (metadata.previousDeviceKey && metadata.deviceSignature) {
      const currentKeyThumbprint = await this.getKeyThumbprint(metadata.deviceSignature.publicKey);
      result.deviceContinuity = currentKeyThumbprint === metadata.previousDeviceKey;
      
      if (!result.deviceContinuity) {
        // Context-aware severity: info initially, warning only with high-risk signals
        const severity = this.determineDeviceChangeSeverity(context);
        result.flags.push({
          flagId: 'device_signing_change',
          severity,
          category: 'identity',
          scope: 'public',
          details: 'Device signing key changed since last upload',
          metadata: {
            currentKeyThumbprint: currentKeyThumbprint,
            previousKeyThumbprint: metadata.previousDeviceKey,
            matches: false
          }
        });
      }
    }

    // Check if this is a known device (for multi-device scenarios)
    if (context?.knownDeviceKeys && metadata.deviceSignature) {
      const currentKeyThumbprint = await this.getKeyThumbprint(metadata.deviceSignature.publicKey);
      if (!context.knownDeviceKeys.has(currentKeyThumbprint)) {
        // New device detected - only flag if combined with suspicious context
        if (context.velocity && context.velocity > 10) {
          result.flags.push({
            flagId: 'new_device_high_velocity',
            severity: 'warning',
            category: 'identity',
            scope: 'public',
            details: 'New device detected with high upload velocity',
            metadata: {
              isNewDevice: true,
              velocity: context.velocity,
              knownDeviceKeys: context.knownDeviceKeys?.size || 0
            }
          });
        }
      }
    }

    // When not present: no penalty, but absence lowers total possible trust score
    // Check if device signature or attestation is missing
    if (!result.deviceProofVerified) {
      const hasSignature = !!metadata.deviceSignature;
      const hasAttestation = !!metadata.deviceAttestation;
      
      result.flags.push({
        flagId: 'device_unverified',
        severity: 'info',
        category: 'identity',
        scope: 'public',
        details: hasSignature 
          ? 'Device signature provided but verification failed or incomplete'
          : hasAttestation
          ? 'Device attestation present but no verified signature'
          : 'No device-bound signing proof provided',
        metadata: {
          deviceSignaturePresent: hasSignature,
          deviceAttestationPresent: hasAttestation,
          deviceProofVerified: false
        }
      });
    }

    return result;
  }

  /**
   * Determine severity of device change based on context
   * First-time device change = info; suspicious context = warning
   */
  private determineDeviceChangeSeverity(
    context?: DeviceAnalysisContext
  ): 'info' | 'warning' {
    if (!context) return 'info';
    
    // Upgrade to warning if combined with high-risk signals
    if (context.velocity && context.velocity > 10) return 'warning';
    if (context.ipAnomaly) return 'warning';
    if (context.accountAge && context.accountAge < 7) return 'warning';  // Very new account
    
    return 'info';  // Default: just informational
  }

  /**
   * Generate a thumbprint from the public key (for continuity tracking)
   * Uses SHA-256 hash of the public key
   */
  private async getKeyThumbprint(publicKey: string): Promise<string> {
    // Parse the public key (could be JWK or base64)
    let keyBytes: Uint8Array;
    
    try {
      // Try parsing as JWK
      const jwk = JSON.parse(Buffer.from(publicKey, 'base64url').toString('utf8'));
      // For ECDSA P-256, extract x and y coordinates
      if (jwk.x && jwk.y) {
        const xBytes = Buffer.from(jwk.x, 'base64url');
        const yBytes = Buffer.from(jwk.y, 'base64url');
        keyBytes = new Uint8Array([...xBytes, ...yBytes]);
      } else {
        // Fallback: use the entire JWK as string
        keyBytes = new TextEncoder().encode(JSON.stringify(jwk));
      }
    } catch {
      // Not JWK, treat as raw bytes
      keyBytes = Buffer.from(publicKey, 'base64url');
    }
    
    // Hash with SHA-256 (async)
    // Convert Uint8Array to ArrayBuffer for crypto.subtle
    // Create a new ArrayBuffer to avoid SharedArrayBuffer issues
    const arrayBuffer = new ArrayBuffer(keyBytes.byteLength);
    const view = new Uint8Array(arrayBuffer);
    view.set(keyBytes);
    const hashBuffer = await crypto.subtle.digest('SHA-256', arrayBuffer);
    return Buffer.from(hashBuffer).toString('base64url');
  }

  /**
   * Verify device signature using ECDSA P-256
   * Based on deviceSignatureService pattern from PUT v1
   */
  private async verifyDeviceSignature(
    publicKey: string,
    signature: string,
    challenge: string
  ): Promise<boolean> {
    try {
      // Parse the public key from JWK format
      let publicKeyJwk: Record<string, unknown>;
      
      try {
        publicKeyJwk = JSON.parse(
          Buffer.from(publicKey, 'base64url').toString('utf8')
        );
      } catch {
        // If not base64url encoded JSON, try direct parse
        publicKeyJwk = JSON.parse(publicKey);
      }

      // Import the public key
      const cryptoKey = await crypto.subtle.importKey(
        'jwk',
        publicKeyJwk,
        {
          name: 'ECDSA',
          namedCurve: 'P-256',
        },
        false,
        ['verify']
      );

      // Convert signature and challenge to ArrayBuffer
      const signatureBuffer = Buffer.from(signature, 'base64url');
      const challengeBuffer = new TextEncoder().encode(challenge);

      // Verify the signature
      const isValid = await crypto.subtle.verify(
        {
          name: 'ECDSA',
          hash: 'SHA-256',
        },
        cryptoKey,
        signatureBuffer,
        challengeBuffer
      );

      return isValid;
    } catch (error) {
      // Signature verification failed
      console.error('Device signature verification error:', error);
      return false;
    }
  }
}

