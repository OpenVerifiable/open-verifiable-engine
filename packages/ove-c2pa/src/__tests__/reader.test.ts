import { describe, it, expect, vi, beforeEach } from 'vitest';
import { C2paReader } from '../index.js';

// Mock @contentauth/c2pa-node
vi.mock('@contentauth/c2pa-node', () => {
  return {
    Reader: {
      fromAsset: vi.fn(),
    },
    Builder: {
      withJson: vi.fn().mockReturnValue({
        sign: vi.fn(),
      }),
    },
    LocalSigner: {
      fromKeyAndCerts: vi.fn(),
    },
  };
});

describe('C2paReader', () => {
  let reader: C2paReader;
  const testBuffer = Buffer.from('test-data');

  beforeEach(() => {
    reader = new C2paReader();
    vi.clearAllMocks();
  });

  it('should handle files without manifest', async () => {
    const { Reader: C2paReader } = await import('@contentauth/c2pa-node');
    // Mock fromAsset to accept path (not buffer) - matches actual implementation
    vi.mocked(C2paReader.fromAsset).mockImplementation(async (options: { path?: string; buffer?: Buffer; mimeType?: string }) => {
      return null as unknown as Awaited<ReturnType<typeof C2paReader.fromAsset>>;
    });

    const result = await reader.read(testBuffer, 'image/jpeg');
    expect(result.hasManifest).toBe(false);
  });

  it('should extract hash from manifest', async () => {
    const { Reader: C2paReader } = await import('@contentauth/c2pa-node');
    
    const mockActiveManifest = {
      assertions: [
        {
          label: 'c2pa.hash.data',
          data: { hash: 'abc123hash' }
        }
      ],
      signature_info: {
        issuer: 'Test Issuer',
        cert_serial_number: '12345'
      }
    };

    // Mock fromAsset to accept path (not buffer) - matches actual implementation
    vi.mocked(C2paReader.fromAsset).mockImplementation(async (options: { path?: string; buffer?: Buffer; mimeType?: string }) => {
      return {
      json: () => ({ active_manifest: 'manifest-id' }),
      getActive: () => mockActiveManifest,
      remoteUrl: () => '',
      isEmbedded: () => true,
      resourceToAsset: async () => 0,
      activeLabel: () => 'manifest-id',
      } as unknown as Awaited<ReturnType<typeof C2paReader.fromAsset>>;
    });

    const result = await reader.read(testBuffer, 'image/png');
    
    expect(result.hasManifest).toBe(true);
    expect(result.c2paHash).toBe('abc123hash');
    expect(result.signerInfo?.organization).toBe('Test Issuer');
  });

  it('should handle manifest without hash', async () => {
    const { Reader: C2paReader } = await import('@contentauth/c2pa-node');
    
    const mockActiveManifest = {
      assertions: [], // No hash assertion
      signature_info: { issuer: 'Test' }
    };

    // Mock fromAsset to accept path (not buffer) - matches actual implementation
    vi.mocked(C2paReader.fromAsset).mockImplementation(async (options: { path?: string; buffer?: Buffer; mimeType?: string }) => {
      // Return a reader that has getActive() method
      return {
      json: () => ({ active_manifest: 'id' }),
      getActive: () => mockActiveManifest,
      remoteUrl: () => '',
      isEmbedded: () => true,
      resourceToAsset: async () => 0,
      activeLabel: () => 'id',
      } as unknown as Awaited<ReturnType<typeof C2paReader.fromAsset>>;
    });

    const result = await reader.read(testBuffer, 'image/jpeg');
    
    expect(result.hasManifest).toBe(true);
    expect(result.c2paHash).toBeNull();
  });

  it('should handle read errors gracefully', async () => {
    const { Reader: C2paReader } = await import('@contentauth/c2pa-node');
    // Mock fromAsset to accept path (not buffer) - matches actual implementation
    vi.mocked(C2paReader.fromAsset).mockImplementation(async (options: { path?: string; buffer?: Buffer; mimeType?: string }) => {
      throw new Error('Read failed');
    });

    const result = await reader.read(testBuffer, 'image/jpeg');
    
    expect(result.hasManifest).toBe(false);
  });

  it('should handle null/undefined assertions', async () => {
    const { Reader: C2paReader } = await import('@contentauth/c2pa-node');
    
    vi.mocked(C2paReader.fromAsset).mockResolvedValue({
      json: () => ({ active_manifest: 'id' }),
      getActive: () => ({
        assertions: null, // Null assertions
        signature_info: { issuer: 'Test' }
      }),
      remoteUrl: () => '',
      isEmbedded: () => true,
      resourceToAsset: async () => 0,
      activeLabel: () => 'id',
    } as unknown as Awaited<ReturnType<typeof C2paReader.fromAsset>>);

    const result = await reader.read(testBuffer, 'image/png');
    expect(result.c2paHash).toBeNull();
  });

  describe('format support', () => {
    it('should include format support info for supported formats', async () => {
      const { Reader: C2paReader } = await import('@contentauth/c2pa-node');
      
      const mockActiveManifest = {
        assertions: [],
        signature_info: { issuer: 'Test' }
      };

      vi.mocked(C2paReader.fromAsset).mockResolvedValue({
        json: () => ({ active_manifest: 'id' }),
        getActive: () => mockActiveManifest,
        remoteUrl: () => '',
        isEmbedded: () => true,
        resourceToAsset: async () => 0,
        activeLabel: () => 'id',
      } as unknown as Awaited<ReturnType<typeof C2paReader.fromAsset>>);

      const result = await reader.read(testBuffer, 'image/jpeg');
      
      expect(result.formatSupport).toBeDefined();
      expect(result.formatSupport?.status).toBe('fully_supported');
      expect(result.formatSupport?.librarySupported).toBe(true);
      expect(result.formatSupport?.mimeType).toBe('image/jpeg');
    });

    it('should return early for ZIP-based formats without calling library', async () => {
      const { Reader: C2paReader } = await import('@contentauth/c2pa-node');
      
      const result = await reader.read(testBuffer, 'application/zip');
      
      // Should not call the library for spec-only formats
      expect(C2paReader.fromAsset).not.toHaveBeenCalled();
      
      expect(result.hasManifest).toBe(false);
      expect(result.formatSupport).toBeDefined();
      expect(result.formatSupport?.status).toBe('spec_only');
      expect(result.formatSupport?.librarySupported).toBe(false);
      expect(result.formatSupport?.specSection).toBe('A.6');
      expect(result.formatSupport?.message).toBeDefined();
    });

    it('should return early for DOCX format without calling library', async () => {
      const { Reader: C2paReader } = await import('@contentauth/c2pa-node');
      
      const result = await reader.read(
        testBuffer,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      
      expect(C2paReader.fromAsset).not.toHaveBeenCalled();
      
      expect(result.hasManifest).toBe(false);
      expect(result.formatSupport?.status).toBe('spec_only');
      expect(result.formatSupport?.librarySupported).toBe(false);
      expect(result.formatSupport?.specSection).toBe('A.6');
      expect(result.formatSupport?.message).toBeDefined();
    });

    it('should return early for EPUB format without calling library', async () => {
      const { Reader: C2paReader } = await import('@contentauth/c2pa-node');
      
      const result = await reader.read(testBuffer, 'application/epub+zip');
      
      expect(C2paReader.fromAsset).not.toHaveBeenCalled();
      
      expect(result.hasManifest).toBe(false);
      expect(result.formatSupport?.status).toBe('spec_only');
      expect(result.formatSupport?.specSection).toBe('A.6');
      expect(result.formatSupport?.librarySupported).toBe(false);
      expect(result.formatSupport?.message).toBeDefined();
    });

    it('should return early for unknown formats without calling library', async () => {
      const { Reader: C2paReader } = await import('@contentauth/c2pa-node');
      
      const result = await reader.read(testBuffer, 'application/unknown-format');
      
      expect(C2paReader.fromAsset).not.toHaveBeenCalled();
      
      expect(result.hasManifest).toBe(false);
      expect(result.formatSupport).toBeDefined();
      expect(result.formatSupport?.status).toBe('unsupported');
      expect(result.formatSupport?.librarySupported).toBe(false);
    });

    it('should include format support info even when library call fails', async () => {
      const { Reader: C2paReader } = await import('@contentauth/c2pa-node');
      vi.mocked(C2paReader.fromAsset).mockRejectedValue(new Error('UnsupportedType'));

      const result = await reader.read(testBuffer, 'image/jpeg');
      
      expect(result.hasManifest).toBe(false);
      expect(result.formatSupport).toBeDefined();
      expect(result.formatSupport?.status).toBe('fully_supported');
    });

    it('should handle case-insensitive MIME types for format support', async () => {
      const result1 = await reader.read(testBuffer, 'APPLICATION/ZIP');
      const result2 = await reader.read(testBuffer, 'application/zip');
      
      expect(result1.formatSupport?.mimeType).toBe('application/zip');
      expect(result2.formatSupport?.mimeType).toBe('application/zip');
      expect(result1.formatSupport?.status).toBe('spec_only');
      expect(result2.formatSupport?.status).toBe('spec_only');
    });

    it('should include format support info in successful manifest reads', async () => {
      const { Reader: C2paReader } = await import('@contentauth/c2pa-node');
      
      const mockActiveManifest = {
        assertions: [
          {
            label: 'c2pa.hash.data',
            data: { hash: 'test-hash' }
          }
        ],
        signature_info: {
          issuer: 'Test Issuer',
          cert_serial_number: '12345'
        }
      };

      vi.mocked(C2paReader.fromAsset).mockResolvedValue({
        json: () => ({ active_manifest: 'manifest-id' }),
        getActive: () => mockActiveManifest,
        remoteUrl: () => '',
        isEmbedded: () => true,
        resourceToAsset: async () => 0,
        activeLabel: () => 'manifest-id',
      } as unknown as Awaited<ReturnType<typeof C2paReader.fromAsset>>);

      const result = await reader.read(testBuffer, 'video/mp4');
      
      // Video formats are not supported in minimal build (images only)
      expect(result.hasManifest).toBe(false);
      expect(result.formatSupport).toBeDefined();
      expect(result.formatSupport?.status).toBe('unsupported');
      expect(result.formatSupport?.librarySupported).toBe(false);
      expect(result.formatSupport?.mimeType).toBe('video/mp4');
    });

    it('should handle FLAC format as spec-only', async () => {
      const { Reader: C2paReader } = await import('@contentauth/c2pa-node');
      
      const result = await reader.read(testBuffer, 'audio/flac');
      
      expect(C2paReader.fromAsset).not.toHaveBeenCalled();
      
      expect(result.hasManifest).toBe(false);
      expect(result.formatSupport?.status).toBe('unsupported');
      expect(result.formatSupport?.librarySupported).toBe(false);
      expect(result.formatSupport?.message).toBeDefined();
    });
  });
});
