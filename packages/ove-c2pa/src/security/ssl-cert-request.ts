/**
 * Certificate enrollment for key rotation — supports two SSL.com surfaces:
 * - C2PA test signer / c2patool API (same as conformance provisioning)
 * - Legacy api.ssl.com code-signing endpoint
 *
 * @see provision-test-cert.ts in @ove/cli for c2patool request shape
 */

export type CertRequestApiMode = 'c2patool' | 'ssl_com';

/** Default C2PA conformance profile (SSL.com C2PA program test signer) */
export const C2PA_DEFAULT_C2PATOOL_ENDPOINT = 'https://api.c2patool.io/v1';
export const C2PA_DEFAULT_CERTIFICATE_PROFILE_ID = '764b6cdd-1c1b-4a46-9967-22a112a0b390';
export const C2PA_DEFAULT_CONFORMING_PRODUCT_ID = '21a5cca2-b9fe-4091-8a98-a1b59c5bae95';

/**
 * Which HTTP API to use when requesting a certificate during rotation.
 * - `c2patool` (default): POST {api}/certificate-requests — aligns with provisionCertificate / conformance.
 * - `ssl_com`: POST https://api.ssl.com/v1/certificates — legacy path.
 */
export function getCertRequestApiMode(): CertRequestApiMode {
  const v = process.env.C2PA_CERT_REQUEST_API?.toLowerCase().trim();
  if (v === 'ssl_com' || v === 'ssl.com') return 'ssl_com';
  return 'c2patool';
}

function c2patoolConfig(apiKey: string, dn: { cn: string; o: string; c: string }) {
  return {
    apiEndpoint: process.env.C2PA_C2PATOOL_API_ENDPOINT || C2PA_DEFAULT_C2PATOOL_ENDPOINT,
    apiKey,
    certificateProfileId:
      process.env.C2PA_CERTIFICATE_PROFILE_ID || C2PA_DEFAULT_CERTIFICATE_PROFILE_ID,
    conformingProductId:
      process.env.C2PA_CONFORMING_PRODUCT_ID || C2PA_DEFAULT_CONFORMING_PRODUCT_ID,
    subject: { cn: dn.cn, o: dn.o, c: dn.c }
  };
}

/**
 * Legacy SSL.com REST API (code signing) — previous default for rotateKeys.
 */
export async function requestCertificateSslComLegacy(
  apiKey: string,
  csr: string,
  dn: { cn: string; o: string; c: string }
): Promise<string> {
  const response = await fetch('https://api.ssl.com/v1/certificates', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      certificate_signing_request: csr,
      certificate_type: 'code_signing',
      validity_period: 365,
      distinguished_name: {
        common_name: dn.cn,
        organization: dn.o,
        country: dn.c
      }
    })
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`SSL.com API failed: ${response.status} - ${error}`);
  }

  const data = (await response.json()) as { certificate?: string; signed_certificate?: string };
  return data.certificate || data.signed_certificate || '';
}

/**
 * C2PA test signer / c2patool API — same contract as packages/ove-cli conformance provision-test-cert.
 */
export async function requestCertificateC2patool(
  apiKey: string,
  csr: string,
  dn: { cn: string; o: string; c: string }
): Promise<string> {
  const config = c2patoolConfig(apiKey, dn);
  const response = await fetch(`${config.apiEndpoint}/certificate-requests`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      certificate_profile_id: config.certificateProfileId,
      certificate_signing_request: csr,
      conforming_product_id: config.conformingProductId,
      experimental: {
        CN: config.subject.cn,
        O: config.subject.o,
        C: config.subject.c
      }
    })
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`C2PA certificate API error: ${response.status} - ${error}`);
  }

  const data = (await response.json()) as Record<string, unknown>;

  let certificate: string | undefined;
  const certs = data.certificates;
  if (Array.isArray(certs) && certs.length > 0) {
    const certObj = certs[0] as Record<string, unknown>;
    certificate =
      (certObj.pem as string) ||
      (certObj.certificate as string) ||
      (certObj.cert as string);
  } else {
    certificate =
      (data.certificate as string) ||
      (data.cert as string) ||
      (data.certificate_pem as string) ||
      (data.pem as string);
  }

  if (!certificate) {
    throw new Error(
      `Certificate not found in API response. Keys: ${Object.keys(data).join(', ')}`
    );
  }

  return typeof certificate === 'string' ? certificate : String(certificate);
}

/**
 * Dispatches to the configured enrollment API (env C2PA_CERT_REQUEST_API).
 */
export async function requestCertificateForRotation(
  apiKey: string,
  csr: string,
  dn: { cn: string; o: string; c: string }
): Promise<string> {
  const mode = getCertRequestApiMode();
  if (mode === 'ssl_com') {
    return requestCertificateSslComLegacy(apiKey, csr, dn);
  }
  return requestCertificateC2patool(apiKey, csr, dn);
}
