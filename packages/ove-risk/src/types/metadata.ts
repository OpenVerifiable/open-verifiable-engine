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
 * GPS coordinates from EXIF data
 */
export interface GPSCoordinates {
  latitude: number;
  longitude: number;
}

/**
 * IP geolocation data
 */
export interface IPGeolocation {
  latitude: number;
  longitude: number;
  country?: string;
  city?: string;
  accuracy?: number; // in km
}

/**
 * Extended asset metadata that includes device authentication evidence
 */
export interface AssetMetadata {
  mimeType?: string;
  size?: number;
  exif?: Record<string, unknown>;
  uploadTimestamp?: string;
  deviceAttestation?: DeviceAttestationMetadata;
  deviceSignature?: DeviceSignatureMetadata;
  previousDeviceKey?: string;  // Device key thumbprint from previous upload (for continuity)
  uploaderIP?: string;  // IP address of uploader (for geolocation)
  pHash?: string;  // 16x16 perceptual hash (medium entropy, balanced) - primary hash for duplicate detection
  pHashSoft?: string;    // 8x8 perceptual hash (low entropy, fast matching)
  pHashPrecise?: string; // 24x24 perceptual hash (high entropy, precise matching)
}













