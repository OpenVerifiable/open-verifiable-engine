/**
 * Tests for OVEngine core functionality
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OVEngine, createOVEngine } from '../index.js';
import type { SignerConfig } from '@ove/c2pa';

// Mock @ove/c2pa module
vi.mock('@ove/c2pa', () => {
  const mockSigner = {
    signAsset: vi.fn(),
  };

  const mockReaderInstance = {
    read: vi.fn(),
  };

  class MockC2paReader {
    read = vi.fn();
    constructor() {
      return mockReaderInstance;
    }
  }

  const mockAssetProcessor = {
    signAsset: vi.fn(),
  };

  return {
    C2paSigner: {
      create: vi.fn().mockResolvedValue(mockSigner),
    },
    C2paReader: MockC2paReader,
    AssetProcessor: {
      signAsset: vi.fn(),
    },
    getFormatSupport: vi.fn(),
  };
});

describe('OVEngine', () => {
  let mockSigner: any;
  let mockReader: any;
  let engine: OVEngine;

  beforeEach(async () => {
    vi.clearAllMocks();

    const { C2paSigner, C2paReader, AssetProcessor, getFormatSupport } = await import('@ove/c2pa');

    mockSigner = {
      signAsset: vi.fn().mockResolvedValue({
        manifestBytes: Buffer.from('manifest'),
        signedAsset: Buffer.from('signed-asset'),
        assetHash: 'test-hash',
      }),
    };

    (C2paSigner.create as any).mockResolvedValue(mockSigner);

    // Get the reader instance from the engine
    engine = new OVEngine({ signer: mockSigner });
    mockReader = (engine as any).reader;

    // Setup reader mock
    mockReader.read = vi.fn().mockResolvedValue({
      hasManifest: true,
      summary: { signer: 'Test Signer' },
    });

    (AssetProcessor.signAsset as any).mockResolvedValue({
      assetHash: 'test-hash',
      manifestBytes: Buffer.from('manifest'),
      signedAsset: Buffer.from('signed-asset'),
    });

    (getFormatSupport as any).mockReturnValue({
      librarySupported: true,
      specSupported: true,
      status: 'supported',
    });
  });

  describe('sign', () => {
    it('should sign an asset with C2PA manifest', async () => {
      const { AssetProcessor } = await import('@ove/c2pa');
      const fileBuffer = Buffer.from('test-image');
      const mimeType = 'image/jpeg';
      const options = { title: 'Test Image' };

      const result = await engine.sign(fileBuffer, mimeType, options);

      expect(AssetProcessor.signAsset).toHaveBeenCalledWith({
        asset: { buffer: fileBuffer, mimeType },
        signer: mockSigner,
        manifestOptions: options,
      });

      expect(result).toEqual({
        assetHash: 'test-hash',
        manifestBytes: Buffer.from('manifest'),
        signedAsset: Buffer.from('signed-asset'),
      });
    });

    it('should sign an asset without options', async () => {
      const { AssetProcessor } = await import('@ove/c2pa');
      const fileBuffer = Buffer.from('test-image');
      const mimeType = 'image/png';

      await engine.sign(fileBuffer, mimeType);

      expect(AssetProcessor.signAsset).toHaveBeenCalledWith({
        asset: { buffer: fileBuffer, mimeType },
        signer: mockSigner,
        manifestOptions: undefined,
      });
    });

    it('should handle signing errors', async () => {
      const { AssetProcessor } = await import('@ove/c2pa');
      (AssetProcessor.signAsset as any).mockRejectedValue(new Error('Signing failed'));

      const fileBuffer = Buffer.from('test-image');
      const mimeType = 'image/jpeg';

      await expect(engine.sign(fileBuffer, mimeType)).rejects.toThrow('Signing failed');
    });
  });

  describe('validate', () => {
    it('should validate an asset with C2PA manifest', async () => {
      const fileBuffer = Buffer.from('test-image');
      const mimeType = 'image/jpeg';

      const result = await engine.validate(fileBuffer, mimeType);

      expect(mockReader.read).toHaveBeenCalledWith(fileBuffer, mimeType);
      expect(result).toEqual({
        hasManifest: true,
        summary: { signer: 'Test Signer' },
      });
    });

    it('should handle validation errors', async () => {
      mockReader.read.mockRejectedValue(new Error('Validation failed'));

      const fileBuffer = Buffer.from('test-image');
      const mimeType = 'image/jpeg';

      await expect(engine.validate(fileBuffer, mimeType)).rejects.toThrow('Validation failed');
    });

    it('should validate without mimeType', async () => {
      const fileBuffer = Buffer.from('test-file');

      await engine.validate(fileBuffer);

      expect(mockReader.read).toHaveBeenCalledWith(fileBuffer, undefined);
    });
  });

  describe('isSupported', () => {
    it('should return true for supported MIME types', async () => {
      const { getFormatSupport } = await import('@ove/c2pa');
      (getFormatSupport as any).mockReturnValue({
        librarySupported: true,
        specSupported: true,
        status: 'supported',
      });

      const result = engine.isSupported('image/jpeg');

      expect(getFormatSupport).toHaveBeenCalledWith('image/jpeg');
      expect(result).toBe(true);
    });

    it('should return false for unsupported MIME types', async () => {
      const { getFormatSupport } = await import('@ove/c2pa');
      (getFormatSupport as any).mockReturnValue({
        librarySupported: false,
        specSupported: false,
        status: 'unsupported',
      });

      const result = engine.isSupported('image/unsupported');

      expect(result).toBe(false);
    });

    it('should return false when formatSupport is undefined', async () => {
      const { getFormatSupport } = await import('@ove/c2pa');
      (getFormatSupport as any).mockReturnValue(undefined);

      const result = engine.isSupported('image/test');

      expect(result).toBe(false);
    });

    it('should return false when librarySupported is undefined', async () => {
      const { getFormatSupport } = await import('@ove/c2pa');
      (getFormatSupport as any).mockReturnValue({
        specSupported: true,
        status: 'spec_only',
      });

      const result = engine.isSupported('image/test');

      expect(result).toBe(false);
    });
  });
});

describe('createOVEngine', () => {
  it('should create an OVEngine instance with signer config', async () => {
    const { C2paSigner } = await import('@ove/c2pa');
    const mockSigner = {
      signAsset: vi.fn(),
    };
    (C2paSigner.create as any).mockResolvedValue(mockSigner);

    const signerConfig: SignerConfig = {
      certificatePath: '/path/to/cert.pem',
      encryptedKeyPath: '/path/to/key.json',
      algorithm: 'es256',
    };

    const engine = await createOVEngine(signerConfig);

    expect(C2paSigner.create).toHaveBeenCalledWith(signerConfig);
    expect(engine).toBeInstanceOf(OVEngine);
  });

  it('should handle signer creation errors', async () => {
    const { C2paSigner } = await import('@ove/c2pa');
    (C2paSigner.create as any).mockRejectedValue(new Error('Signer creation failed'));

    const signerConfig: SignerConfig = {
      certificatePath: '/path/to/cert.pem',
      encryptedKeyPath: '/path/to/key.json',
    };

    await expect(createOVEngine(signerConfig)).rejects.toThrow('Signer creation failed');
  });
});

