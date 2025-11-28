# Device-Based Wallet Signing Implementation (PUT v1)

**Context**: This document captures how device-based wallet signing was implemented in the OriginVault Public Utility Tool (PUT) v1, and how it maps to ERR v2 Story 4.2 (Device Fingerprinting).

---

## ✅ **Key Finding: Device-Wallet Signing = Strongest Form of Device Fingerprinting**

The PUT implementation confirms that **signing with a device-based wallet absolutely counts as device fingerprinting** — and it's the **strongest, most privacy-preserving form** available.

---

## 🔐 **Implementation Patterns from PUT v1**

### **1. WebAuthn Device-Bound Key Creation**

**File**: `ov-public-utility-tool/src/services/secureGuestKeyRing.ts`

```typescript
async createWebAuthnCredential(sessionId: string): Promise<SecureDeviceKeyPair> {
  const credential = await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: 'OriginVault', id: window.location.hostname },
      user: { 
        id: crypto.getRandomValues(new Uint8Array(16)), 
        name: `anon-${sessionId.slice(0, 8)}`, 
        displayName: 'Anonymous User' 
      },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }], // ES256
      authenticatorSelection: { 
        authenticatorAttachment: 'platform',  // ✅ Device-bound
        userVerification: 'required',          // ✅ Biometric gating
        residentKey: 'preferred'              // ✅ Non-exportable
      },
      timeout: 60000,
    }
  }) as PublicKeyCredential;
  
  // Create signing function that requires biometric unlock
  const sign = async (bytes: ArrayBuffer): Promise<ArrayBuffer> => {
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [{ type: 'public-key', id: credential.rawId }],
        userVerification: 'required',  // ✅ Forces biometric unlock
        timeout: 60000,
      }
    }) as PublicKeyCredential;
    
    return (assertion.response as AuthenticatorAssertionResponse).signature;
  };
  
  return { sign, publicJwk, keyId, credentialId };
}
```

**Key Features**:
- ✅ **Device-bound**: `authenticatorAttachment: 'platform'` ensures secure enclave usage
- ✅ **Biometric gating**: `userVerification: 'required'` forces FaceID/TouchID/Windows Hello
- ✅ **Non-exportable**: `residentKey: 'preferred'` keeps keys in hardware
- ✅ **Cryptographic proof**: Signature proves device + biometric presence

---

### **2. Biometric-Authenticated Signing Flow**

**File**: `ov-public-utility-tool/src/hooks/useSessionSigning.ts`

```typescript
const signMessage = useCallback(async (message: string): Promise<SignedMessageData | null> => {
  // Step 1: Authenticate with biometrics to ensure user is present
  console.log('🔐 Authenticating with biometrics for signing...');
  const authResult = await authenticateWithDeviceVerificationForIndexedDBSession(
    secureSession.sessionId
  );
  if (!authResult.success) {
    throw new Error(authResult.error || 'Biometric authentication failed');
  }

  // Step 2: Re-derive the DID data (includes private key) from biometric + session
  const localDIDData = await deriveDIDFromDevice(
    secureSession.sessionId, 
    secureSession.credentialId
  );

  // Step 3: Create Veramo agent and sign the message
  const agent = await createSigningAgent();
  await agent.didManagerImport({
    did: localDIDData.did,
    keys: [{
      kid: `${localDIDData.did}#key-1`,
      type: 'Ed25519',
      kms: 'local',
      privateKeyHex: localDIDData.privateKey
    }],
    services: [],
    provider: 'did:key'
  });

  // Sign the message
  const jws = await agent.createVerifiableCredential({
    credential: {
      issuer: localDIDData.did,
      '@context': ['https://www.w3.org/2018/credentials/v1'],
      type: ['VerifiableCredential', 'MessageCredential'],
      credentialSubject: { message, timestamp: new Date().toISOString() }
    },
    proofFormat: 'jwt'
  });

  return {
    message,
    signature: jws.proof.jwt || '',
    did: secureSession.sessionId,
    publicKey: localDIDData.publicKey,
    timestamp: new Date().toISOString()
  };
}, [secureSession, deriveDIDFromDevice, createSigningAgent]);
```

**Key Features**:
- ✅ **Biometric gate**: Every signature requires FaceID/TouchID unlock
- ✅ **Device-bound DID**: Derived from device credential, not stored keys
- ✅ **Verifiable proof**: JWT signature proves device + user presence

---

### **3. Device Signature Verification**

**File**: `ov-vault-agent/src/services/deviceSignatureService.ts`

```typescript
export async function verifyDeviceSignature(
  devicePublicKey: string,
  deviceSignature: string,
  challenge: string
): Promise<boolean> {
  // Parse the public key from JWK format
  const publicKeyJwk = JSON.parse(
    Buffer.from(devicePublicKey, 'base64').toString('utf8')
  );
  
  // Import the public key
  const publicKey = await crypto.subtle.importKey(
    'jwk',
    publicKeyJwk,
    {
      name: 'ECDSA',
      namedCurve: 'P-256',
    },
    false,
    ['verify']
  );

  // Verify the signature
  const isValid = await crypto.subtle.verify(
    {
      name: 'ECDSA',
      hash: 'SHA-256',
    },
    publicKey,
    signatureBuffer,
    challengeBuffer
  );

  return isValid;
}
```

**Key Features**:
- ✅ **Cryptographic verification**: ECDSA P-256 signature verification
- ✅ **Challenge-response**: Prevents replay attacks
- ✅ **Device-bound proof**: Public key tied to hardware

---

### **4. Trust Scoring Based on Device Attestation**

**File**: `ov-vault-agent/src/services/trustPolicyEngine.service.ts`

```typescript
async calculateDeviceBindingTrustPoints(params: DeviceBindingTrustParams): Promise<number> {
  let points = this.policy.deviceBinding.base; // Base: 15 points

  // Add AAGUID bonus (device type)
  const aaguidBonus = this.policy.deviceBinding.aaguidBonus[params.aaguid] || 0;
  points += aaguidBonus;

  // Add attestation bonus (verification level)
  const attestationBonus = this.policy.deviceBinding.attestationBonus[params.attestationType] || 0;
  points += attestationBonus;

  return points; // Range: 15-25 points
}
```

**Trust Policy** (from `webauthn.service.ts`):

```typescript
public calculateDeviceTrustBonus(params: {
  aaguid?: string;
  attestationType?: string;
  backedUp?: boolean;
  deviceType?: string;
}): number {
  let bonus = 5; // base for WebAuthn presence

  if (params.aaguid && this.isSecureAAGUID(params.aaguid)) {
    bonus += 3; // YubiKey, Windows Hello, Touch ID
  }

  if (params.attestationType === 'attestation_ca' || params.attestationType === 'basic') {
    bonus += 2; // CA-attested device
  } else if (params.attestationType === 'anonca') {
    bonus += 1; // Anonymous CA attestation
  }

  if (params.backedUp === false) {
    bonus += 2; // Non-backed-up security key (stronger)
  }

  return Math.min(15, bonus);
}

private isSecureAAGUID(aaguid: string): boolean {
  const secureAAGUIDs = new Set<string>([
    'adce0002-35bc-c60a-648b-0b25f1f05503', // YubiKey
    'ee882879-721c-4913-9775-3dfcce97072a', // Windows Hello
    '6d44ba9b-f6ec-2e49-b930-0c8fe920cb73', // Touch ID
  ]);
  return secureAAGUIDs.has(aaguid);
}
```

**Trust Points Breakdown**:
- **Base**: 15 points (device-bound signing)
- **AAGUID bonus**: +2 to +5 (device type)
- **Attestation bonus**: +1 to +5 (verification level)
- **Total range**: 15-25 points

---

### **5. Device Binding Credential Issuance**

**File**: `ov-vault-agent/src/services/deviceBindingService.ts`

```typescript
async issueDeviceBindingCredential(params: DeviceBindingParams): Promise<DeviceBindingResult> {
  // Verify WebAuthn response
  const attestationData = await this.verifyWebAuthnAttestation(params.webauthnResponse);
  
  // Extract device information from attestation
  const deviceInfo = {
    aaguid: attestationData.aaguid,
    attestationType: attestationData.attestationType,
    deviceType: attestationData.deviceType,
    backedUp: attestationData.backedUp
  };

  // NOTE: Trust score is calculated LOCALLY by the risk engine, NOT embedded in the credential.
  // The credential only stores verifiable facts.

  // Issue credential
  const result = await this.credentialIssuer.issueDeviceBindingCredential({
    sessionId: params.sessionId,
    webauthnResponse: params.webauthnResponse,
    presenceRef: params.presenceRef
  });

  return {
    credential: result.credential,
    // trustPoints: REMOVED - calculated locally by policy
    sessionId: result.sessionId,
    credentialId: result.credentialId,
    deviceInfo
  };
}
```

**Credential Structure** (Facts Only):
```json
{
  "type": ["VerifiableCredential", "DeviceBindingCredential"],
  "credentialSubject": {
    "id": "did:key:z6Mk...",
    "type": "ov:DeviceBinding",
    "ov:sessionId": "...",
    "ov:aaguid": "ee882879-721c-4913-9775-3dfcce97072a",
    "ov:attestationType": "attestation_ca",
    "ov:deviceType": "Windows Hello",
    "ov:backedUp": false
  }
}
```

**⚠️ Critical Design Principle**: 
- **No numeric trust scores** are embedded in credentials
- **No "trust levels"** or "reputation points" in VCs
- **Only verifiable facts** (AAGUID, attestation type, device type, backup state)
- **Consumers MUST derive** any risk or trust score from these claims using their own policies
- **Scoring is local and ephemeral** — computed by each tenant's risk engine, not stored in credentials

**Future Privacy Enhancement**: Over time, `DeviceBindingCredential` may support selective disclosure / ZK proofs for AAGUID and attestation-type claims to avoid over-exposing device fingerprinting data. For example, a verifier might prove "has secure device binding" without revealing the specific AAGUID.

---

## 🧩 **Mapping to ERR v2 Story 4.2**

### **Story 4.2 — Device Fingerprinting**

**Original Requirements**:
- Extract `Make`, `Model`, `Software` tags (EXIF)
- Compare against a known "trusted device" database
- Flag `unknown_device_signature` for anomalies

**PUT v1 Implementation (Better Approach)**:
- ✅ **Device-bound cryptographic keys** (WebAuthn) instead of EXIF metadata
- ✅ **Attestation-based trust** (AAGUID, attestation type) instead of device database
- ✅ **Biometric gating** (FaceID/TouchID) instead of software version checks
- ✅ **Policy-driven scoring** (locally calculated, not embedded in credentials) instead of binary flags

---

## 🎯 **ERR v2 Implementation Recommendations**

### **0. Metadata Schema (What ERR Expects)**

**Location**: `packages/ove-risk/src/types/metadata.ts`

```typescript
/**
 * Device signature metadata from WebAuthn signing
 */
export interface DeviceSignatureMetadata {
  publicKey: string;   // base64url JWK or thumbprint
  signature: string;   // base64url ECDSA signature
  challenge: string;   // base64url challenge used for signing
}

/**
 * Device attestation metadata from WebAuthn attestation
 */
export interface DeviceAttestationMetadata {
  aaguid: string;  // Authenticator Attestation Globally Unique Identifier
  attestationType: 'attestation_ca' | 'basic' | 'anonca' | 'none';
  deviceType?: string;  // e.g. 'Windows Hello', 'Touch ID', 'YubiKey'
  backedUp?: boolean;   // Whether the key is backed up (false = stronger)
}

/**
 * Extended asset metadata that includes device authentication evidence
 */
export interface AssetMetadata {
  // ... other metadata fields ...
  
  deviceSignature?: DeviceSignatureMetadata;
  deviceAttestation?: DeviceAttestationMetadata;
  previousDeviceKey?: string;  // Device key thumbprint from previous upload (for continuity)
}
```

**Key Design Principle**: The analyzer extracts **verifiable facts only**. All scoring is delegated to `TrustPolicyEngine`, which applies tenant-specific policies.

---

### **1. Device Authentication Analyzer**

**Location**: `packages/ove-risk/src/analyzers/device/DeviceAuthenticationAnalyzer.ts`

```typescript
import { TrustPolicyEngine } from '../../trust-policy-engine';
import type { AssetMetadata, DeviceSignatureMetadata, DeviceAttestationMetadata } from '../../types/metadata';

export interface DeviceAnalysisResult {
  deviceProofVerified: boolean;
  deviceType: string | null;
  attestationType: string | null;
  aaguid: string | null;
  backedUp: boolean | null;
  deviceContinuity: boolean | null;  // true if same key as previous upload
  flags: Array<{
    type: string;
    severity: 'info' | 'warning' | 'error';
    message: string;
  }>;
  // NOTE: No trustBoost here - that's calculated by TrustPolicyEngine
}

export class DeviceAuthenticationAnalyzer {
  constructor(private trustPolicy: TrustPolicyEngine) {}

  /**
   * Analyze device-bound signing evidence
   * Returns verifiable facts only. Scoring is done by TrustPolicyEngine.
   */
  async analyze(
    metadata: AssetMetadata,
    context?: {
      velocity?: number;  // uploads per minute
      ipAnomaly?: boolean;
      accountAge?: number;  // days
      knownDeviceKeys?: Set<string>;  // previously seen device keys for this DID
    }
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
          type: 'device_signature_invalid',
          severity: 'warning',
          message: 'Device signature verification failed'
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
      const currentKeyThumbprint = this.getKeyThumbprint(metadata.deviceSignature.publicKey);
      result.deviceContinuity = currentKeyThumbprint === metadata.previousDeviceKey;
      
      if (!result.deviceContinuity) {
        // Context-aware severity: info initially, warning only with high-risk signals
        const severity = this.determineDeviceChangeSeverity(context);
        result.flags.push({
          type: 'device_signing_change',
          severity,
          message: 'Device signing key changed since last upload'
        });
      }
    }

    // Check if this is a known device (for multi-device scenarios)
    if (context?.knownDeviceKeys && metadata.deviceSignature) {
      const currentKeyThumbprint = this.getKeyThumbprint(metadata.deviceSignature.publicKey);
      if (!context.knownDeviceKeys.has(currentKeyThumbprint)) {
        // New device detected - only flag if combined with suspicious context
        if (context.velocity && context.velocity > 10) {
          result.flags.push({
            type: 'new_device_high_velocity',
            severity: 'warning',
            message: 'New device detected with high upload velocity'
          });
        }
      }
    }

    // When not present: no penalty, but absence lowers total possible trust score
    if (!result.deviceProofVerified) {
      result.flags.push({
        type: 'device_proof_missing',
        severity: 'info',
        message: 'No device-bound signing proof provided'
      });
    }

    return result;
  }

  /**
   * Determine severity of device change based on context
   * First-time device change = info; suspicious context = warning
   */
  private determineDeviceChangeSeverity(
    context?: { velocity?: number; ipAnomaly?: boolean; accountAge?: number }
  ): 'info' | 'warning' {
    if (!context) return 'info';
    
    // Upgrade to warning if combined with high-risk signals
    if (context.velocity && context.velocity > 10) return 'warning';
    if (context.ipAnomaly) return 'warning';
    if (context.accountAge && context.accountAge < 7) return 'warning';  // Very new account
    
    return 'info';  // Default: just informational
  }

  private getKeyThumbprint(publicKey: string): string {
    // Generate a thumbprint from the public key (e.g., SHA-256 hash)
    // This is used for continuity tracking, not for verification
    // ...
  }

  private async verifyDeviceSignature(
    publicKey: string,
    signature: string,
    challenge: string
  ): Promise<boolean> {
    // Use deviceSignatureService pattern from PUT v1
    // ECDSA P-256 verification via crypto.subtle
    // ...
  }
}
```

**Key Changes**:
- ✅ **No hardcoded trust boost** — analyzer returns facts only
- ✅ **AAGUID mapping removed** — policy engine owns device trust mappings
- ✅ **Context-aware severity** — `device_signing_change` is info by default, warning only with high-risk context
- ✅ **Multi-device support** — tracks known device keys per DID

---

### **2. Integration with Risk Analyzer**

**Location**: `packages/ove-risk/src/risk-analyzer.ts`

```typescript
import { DeviceAuthenticationAnalyzer } from './analyzers/device/DeviceAuthenticationAnalyzer';
import { TrustPolicyEngine } from './trust-policy-engine';

export class RiskAnalyzer {
  constructor(
    private trustPolicy: TrustPolicyEngine,
    private deviceAnalyzer: DeviceAuthenticationAnalyzer
  ) {}

  async analyze(asset: Asset, metadata: AssetMetadata, context?: AnalysisContext): Promise<RiskAnalysis> {
    const analysis: RiskAnalysis = {
      flags: [],
      trustScore: 0,
      signals: {}
    };

    // Device authentication analysis (extracts facts only)
    const deviceAnalysis = await this.deviceAnalyzer.analyze(metadata, {
      velocity: context?.velocity,
      ipAnomaly: context?.ipAnomaly,
      accountAge: context?.accountAge,
      knownDeviceKeys: context?.knownDeviceKeys
    });

    // Store device facts as signals
    analysis.signals.deviceProof = {
      verified: deviceAnalysis.deviceProofVerified,
      deviceType: deviceAnalysis.deviceType,
      attestationType: deviceAnalysis.attestationType,
      aaguid: deviceAnalysis.aaguid,
      backedUp: deviceAnalysis.backedUp,
      continuity: deviceAnalysis.deviceContinuity
    };

    // Calculate trust boost using policy engine (not hardcoded in analyzer)
    if (deviceAnalysis.deviceProofVerified && deviceAnalysis.attestationType) {
      const deviceTrustBoost = this.trustPolicy.calculateDeviceBindingTrustBoost({
        aaguid: deviceAnalysis.aaguid || undefined,
        attestationType: deviceAnalysis.attestationType,
        backedUp: deviceAnalysis.backedUp ?? undefined,
        deviceType: deviceAnalysis.deviceType || undefined,
        continuity: deviceAnalysis.deviceContinuity ?? false
      });
      
      analysis.trustScore += deviceTrustBoost;
    }

    // Add device-related flags
    analysis.flags.push(...deviceAnalysis.flags);

    return analysis;
  }
}
```

**Key Design**: The analyzer extracts facts; `TrustPolicyEngine` applies tenant-specific scoring policies. This keeps credentials portable and scoring local.

---

### **3. New Risk Flags**

**Location**: `packages/ove-risk/src/flags.ts`

```typescript
export const DEVICE_FLAGS = {
  DEVICE_PROOF_VERIFIED: {
    type: 'device_proof_verified',
    severity: 'pass',
    message: 'Device-bound signing proof verified'
  },
  DEVICE_PROOF_MISSING: {
    type: 'device_proof_missing',
    severity: 'info',
    message: 'No device-bound signing proof provided'
  },
  DEVICE_SIGNING_CHANGE: {
    type: 'device_signing_change',
    severity: 'warning',
    message: 'Device signing key changed since last upload'
  },
  DEVICE_ATTESTATION_INVALID: {
    type: 'device_attestation_invalid',
    severity: 'warning',
    message: 'Device attestation verification failed'
  }
};
```

---

## 📊 **Trust Score Calculation (Policy-Driven)**

### **Trust Boost Formula (Example Policy)**

The `TrustPolicyEngine` applies tenant-specific policies. Example calculation:

```typescript
// Inside TrustPolicyEngine (configurable per tenant)
calculateDeviceBindingTrustBoost(params: {
  aaguid?: string;
  attestationType?: string;
  backedUp?: boolean;
  deviceType?: string;
  continuity?: boolean;
}): number {
  let boost = 0;
  
  // Base boost for device-bound signing
  if (params.attestationType) {
    boost += 10;  // Base device binding
    
    // Attestation quality bonus
    if (params.attestationType === 'attestation_ca') boost += 5;
    else if (params.attestationType === 'basic') boost += 2;
    
    // Secure device bonus (AAGUID mapping in policy config)
    if (params.aaguid && this.policy.deviceBinding.secureAAGUIDs.has(params.aaguid)) {
      boost += 3;
    }
    
    // Non-backed-up bonus (stronger security)
    if (params.backedUp === false) boost += 2;
    
    // Continuity bonus
    if (params.continuity) boost += 2;
  }
  
  return boost;  // Typical range: 10-24 points
}
```

**Key Design Principles**:
- ✅ **Policy-driven** — AAGUID mappings, weights, and thresholds live in `DeviceBindingTrustPolicy` config
- ✅ **Tenant-specific** — Different tenants can use different weights/thresholds
- ✅ **Not embedded** — No numeric scores in credentials or manifests
- ✅ **Recomputed** — Score is calculated fresh by each risk engine run

### **When Not Present**

- **No penalty** — but absence lowers the total possible trust score
- **Info flag** — `device_proof_missing` (not a risk, just informational)

### **When Inconsistent**

- **Context-aware severity**:
  - **Info** — First-time device change (normal for multi-device users)
  - **Warning** — Device change + high-risk context (high velocity, IP anomaly, very new account)
- **Multi-device support** — Tracks known device keys per DID; flags only when combined with suspicious signals

---

## 🔍 **Comparison: EXIF vs. Device-Wallet Signing**

| Property | EXIF Device Metadata | Device-Wallet Signing |
|----------|---------------------|----------------------|
| **Spoofable** | ✅ Easy (edit EXIF) | ❌ Impossible (hardware-sealed key) |
| **Privacy** | ⚠️ Weak (unique identifiers) | ✅ Strong (no cross-site tracking) |
| **Verifiable** | ⚠️ Weak (metadata only) | ✅ Strong (cryptographic proof) |
| **User Consent** | ❌ None | ✅ Built-in (biometric prompt) |
| **SSI Alignment** | ❌ Not really | ✅ 100% yes |
| **Trust Score** | 0-5 points | Locally calculated (15-25 points) |

---

## ✅ **Key Takeaways for ERR v2**

1. **Device-wallet signing IS device fingerprinting** — the strongest form
2. **Use WebAuthn + attestation** instead of EXIF metadata
3. **Facts-only credentials** — No trust points embedded; scoring is policy-driven and local
4. **Trust boost, not penalty** — presence adds points, absence doesn't subtract
5. **Biometric gating required** — `userVerification: 'required'`
6. **Device continuity matters** — track same key over time
7. **Attestation quality matters** — CA-attested > basic > none
8. **Context-aware flags** — Device change is info by default; warning only with high-risk context
9. **Policy owns scoring** — AAGUID mappings and weights live in `TrustPolicyEngine`, not analyzers
10. **Multi-device support** — Track known devices per DID; don't penalize legitimate device switching

---

## 📚 **References**

- **ADR VA-023**: Device Signature & WebAuthn Verification
- **PUT Implementation**: `ov-public-utility-tool/src/services/secureGuestKeyRing.ts`
- **Trust Policy**: `ov-vault-agent/src/services/trustPolicyEngine.service.ts`
- **Device Binding**: `ov-vault-agent/src/services/deviceBindingService.ts`
- **WebAuthn Service**: `ov-vault-agent/src/services/webauthn.service.ts`

---

**Next Steps**:
1. Implement `DeviceAuthenticationAnalyzer` in ERR v2 (facts-only, no scoring)
2. Create `DeviceBindingTrustPolicy` config (AAGUID mappings, weights, thresholds)
3. Integrate with `RiskAnalyzer.analyze()` (delegate scoring to `TrustPolicyEngine`)
4. Add device flags to flag registry (context-aware severity)
5. Add device continuity tracking (known device keys per DID)
6. Add metadata schema types (`DeviceSignatureMetadata`, `DeviceAttestationMetadata`)
7. Consider selective disclosure / ZK proofs for privacy-preserving device attestation claims

