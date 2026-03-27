/**
 * @conformance O.2 — certificate enrollment API selection for rotation
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  getCertRequestApiMode,
  requestCertificateForRotation,
  requestCertificateC2patool,
  requestCertificateSslComLegacy
} from '../ssl-cert-request.js';

describe('ssl-cert-request', () => {
  let restoreFetch: typeof globalThis.fetch;

  beforeEach(() => {
    restoreFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = restoreFetch;
    delete process.env.C2PA_CERT_REQUEST_API;
    vi.restoreAllMocks();
  });

  it('getCertRequestApiMode defaults to c2patool', () => {
    delete process.env.C2PA_CERT_REQUEST_API;
    expect(getCertRequestApiMode()).toBe('c2patool');
  });

  it('getCertRequestApiMode respects C2PA_CERT_REQUEST_API=ssl_com', () => {
    process.env.C2PA_CERT_REQUEST_API = 'ssl_com';
    expect(getCertRequestApiMode()).toBe('ssl_com');
  });

  it('requestCertificateC2patool posts to certificate-requests', async () => {
    const pem = '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----';
    const fetchMock = vi.fn(async (url: string) => {
      expect(url).toContain('/certificate-requests');
      return {
        ok: true,
        status: 200,
        json: async () => ({ certificates: [{ pem, serial: 'abc' }] })
      } as Response;
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const out = await requestCertificateC2patool('k', 'CSR-DATA', {
      cn: 'Test',
      o: 'Org',
      c: 'US'
    });
    expect(out).toContain('BEGIN CERTIFICATE');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('requestCertificateForRotation uses c2patool by default', async () => {
    delete process.env.C2PA_CERT_REQUEST_API;
    const fetchMock = vi.fn(async (url: string) => {
      expect(url).toContain('c2patool.io');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          certificates: [{ pem: mockCertificate(), serial: '1' }]
        })
      } as Response;
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await requestCertificateForRotation('key', 'csr', { cn: 'A', o: 'B', c: 'US' });
    expect(fetchMock).toHaveBeenCalled();
  });

  it('requestCertificateForRotation uses legacy SSL.com when configured', async () => {
    process.env.C2PA_CERT_REQUEST_API = 'ssl_com';
    const fetchMock = vi.fn(async (url: string) => {
      expect(url).toContain('api.ssl.com');
      return {
        ok: true,
        status: 200,
        json: async () => ({ certificate: mockCertificate() })
      } as Response;
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await requestCertificateForRotation('key', 'csr', { cn: 'A', o: 'B', c: 'US' });
  });

  it('requestCertificateSslComLegacy targets api.ssl.com', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      expect(url).toBe('https://api.ssl.com/v1/certificates');
      return {
        ok: true,
        status: 200,
        json: async () => ({ certificate: mockCertificate() })
      } as Response;
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await requestCertificateSslComLegacy('key', 'csr', { cn: 'A', o: 'B', c: 'US' });
  });
});

function mockCertificate(): string {
  return `-----BEGIN CERTIFICATE-----
MIIBkTCB+wIJAKLhTestAAAAMA0GCSqGSIb3DQEBCwUAMBExCzAJBgNVBAYTAlVTMB4X
DTI2MDEwMTAwMDAwMFoXDTI3MDEwMTAwMDAwMFowETELMAkGA1UEBhMCVVMwWTATBgcq
hkjOPQIBBggqhkjOPQMBBwNCAASampleCertForTestPurposesOnly1234567890
-----END CERTIFICATE-----`;
}
