/**
 * C2PA helper functions
 * Replaces deprecated c2pa package utilities
 */

/**
 * Select producer information from a C2PA manifest
 * Extracts producer data from the manifest's assertions
 */
export function selectProducer(manifest: any): any {
  if (!manifest) return null;
  
  // Try to find producer in assertions
  const assertions = manifest.assertions || [];
  
  // Look for c2pa.thumbnail or c2pa.claim_generator_info
  for (const assertion of assertions) {
    if (assertion.label === 'c2pa.thumbnail' || assertion.label === 'c2pa.claim_generator_info') {
      const data = assertion.data;
      if (data?.producer) {
        return data.producer;
      }
    }
  }
  
  // Try to get from claimGenerator
  if (manifest.claimGenerator) {
    return {
      name: manifest.claimGenerator,
      product: manifest.claimGenerator
    };
  }
  
  // Try signatureInfo
  if (manifest.signatureInfo?.issuer) {
    return {
      name: manifest.signatureInfo.issuer,
      product: manifest.signatureInfo.issuer
    };
  }
  
  return null;
}

/**
 * Generate a verify URL for C2PA content
 * Creates a URL to verify the content using Content Credentials Verify
 */
export function generateVerifyUrl(imageSrc: string): string {
  if (!imageSrc) return '';
  
  // If it's already a data URL or blob URL, we can't verify it externally
  if (imageSrc.startsWith('data:') || imageSrc.startsWith('blob:')) {
    return '';
  }
  
  // Use Content Credentials Verify service
  return `https://verify.contentauthenticity.org/inspect?source=${encodeURIComponent(imageSrc)}`;
}

