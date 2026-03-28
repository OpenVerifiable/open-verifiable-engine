/**
 * SSL.com C2PA certificate enrollment (api.c2patool.io).
 * Shared by server bootstrap and CLI provisioning.
 */

import { generateKeyPairSync } from 'node:crypto';
import { writeFile, readFile, rm, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execSync } from 'node:child_process';

export interface CSRRequest {
  cn: string;
  o: string;
  c: string;
}

export interface SSLConfig {
  certificateProfileId: string;
  conformingProductId: string;
  apiKey: string;
  apiEndpoint: string;
  subject: CSRRequest;
}

/** Default C2PA test profile IDs (SSL.com c2patool API). */
export const DEFAULT_SSLCOM_CERTIFICATE_PROFILE_ID = '764b6cdd-1c1b-4a46-9967-22a112a0b390';
export const DEFAULT_SSLCOM_CONFORMING_PRODUCT_ID = '21a5cca2-b9fe-4091-8a98-a1b59c5bae95';
export const DEFAULT_SSLCOM_API_ENDPOINT = 'https://api.c2patool.io/v1';

/** Public SSL.com c2patool conformance test key (same as CLI `provision-test-cert` default). Not for production. */
export const SSLCOM_CONFORMANCE_TEST_API_KEY =
  '9b049052a999e98dd5c63b480c523c703a9df4d633910310f0b965bc278993ab';

export function generateKeyPair(): { privateKey: string; publicKey: string } {
  const { privateKey, publicKey } = generateKeyPairSync('ec', {
    namedCurve: 'P-256',
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });
  return { privateKey, publicKey };
}

export async function createCSR(privateKey: string, subject: CSRRequest): Promise<string> {
  const tempDir = join(tmpdir(), `csr-${Date.now()}`);
  const keyPath = join(tempDir, 'private.pem');
  const csrPath = join(tempDir, 'request.csr');

  try {
    await mkdir(tempDir, { recursive: true });
    await writeFile(keyPath, privateKey);
    const subjectString = `/C=${subject.c}/O=${subject.o}/CN=${subject.cn}`;
    execSync(`openssl req -new -key "${keyPath}" -out "${csrPath}" -subj "${subjectString}"`, {
      stdio: 'pipe'
    });
    const csr = await readFile(csrPath, 'utf8');
    await rm(tempDir, { recursive: true, force: true });
    return csr;
  } catch (error) {
    try {
      await rm(tempDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
    throw error;
  }
}

export async function requestCertificate(
  csr: string,
  config: SSLConfig
): Promise<{ certificate: string; serialNumber: string }> {
  const response = await fetch(`${config.apiEndpoint}/certificate-requests`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`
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
    throw new Error(`SSL.com API error: ${response.status} - ${error}`);
  }

  const data = (await response.json()) as Record<string, unknown>;

  let certificate: string | undefined;
  let serialNumber: string | undefined;

  const certs = data.certificates;
  if (Array.isArray(certs) && certs.length > 0) {
    const certObj = certs[0] as Record<string, unknown>;
    certificate =
      (certObj.pem as string) ||
      (certObj.certificate as string) ||
      (certObj.cert as string);
    serialNumber =
      (certObj.serial as string) ||
      (certObj.serial_number as string) ||
      (certObj.serialNumber as string);
  } else {
    certificate =
      (data.certificate as string) ||
      (data.cert as string) ||
      (data.certificate_pem as string) ||
      (data.pem as string);
    const chain = data.certificate_chain as unknown[] | undefined;
    if (!certificate && Array.isArray(chain) && chain[0]) {
      certificate = String(chain[0]);
    }
    serialNumber =
      (data.serial_number as string) ||
      (data.serialNumber as string) ||
      (data.serial as string) ||
      (data.id as string) ||
      (data.certificate_id as string);
  }

  if (!certificate) {
    throw new Error(
      `Certificate not found in API response. Available keys: ${Object.keys(data).join(', ')}`
    );
  }

  const certString = typeof certificate === 'string' ? certificate : String(certificate);
  return {
    certificate: certString,
    serialNumber: serialNumber ? String(serialNumber) : 'N/A'
  };
}
