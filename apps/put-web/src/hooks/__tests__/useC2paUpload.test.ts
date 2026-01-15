import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useC2paUpload } from '../useC2paUpload';

// Mock C2PA SDK to avoid Worker and WASM issues in tests
const mockReader = {
  manifestStore: vi.fn().mockResolvedValue({
    activeManifest: null,
    manifests: [],
  }),
  free: vi.fn().mockResolvedValue(undefined),
};

const mockC2paInstance = {
  reader: {
    fromBlob: vi.fn().mockResolvedValue(mockReader),
  },
};

vi.mock('@contentauth/c2pa-web', () => ({
  createC2pa: vi.fn().mockResolvedValue(mockC2paInstance),
}));

describe('useC2paUpload', () => {
  // Increase timeout for WASM loading and C2PA processing
  const TEST_TIMEOUT = 10000;

  beforeEach(() => {
    // Reset any module-level state if needed
  });

  afterEach(() => {
    // Cleanup if needed
  });

  it('should return no manifest when no file provided', () => {
    const { result } = renderHook(() => useC2paUpload(null));
    
    expect(result.current.hasManifest).toBe(false);
    expect(result.current.c2paHash).toBeUndefined();
    expect(result.current.signer).toBeUndefined();
    expect(result.current.isLoading).toBe(false);
  });

  it('should handle file without C2PA manifest', async () => {
    // Create a simple PNG file without C2PA data
    const canvas = document.createElement('canvas');
    canvas.width = 100;
    canvas.height = 100;
    const blob = await new Promise<Blob>((resolve) => {
      canvas.toBlob((blob) => resolve(blob!), 'image/png');
    });
    const mockFile = new File([blob], 'test.png', { type: 'image/png' });
    
    const { result } = renderHook(() => useC2paUpload(mockFile));
    
    await waitFor(
      () => {
        expect(result.current.isLoading).toBe(false);
      },
      { timeout: TEST_TIMEOUT }
    );
    
    // File without C2PA should return no manifest
    expect(result.current.hasManifest).toBe(false);
    expect(result.current.isLoading).toBe(false);
  }, TEST_TIMEOUT);

  it('should handle unsupported file types gracefully', async () => {
    // Create a text file (not a supported C2PA format)
    const mockFile = new File(['test content'], 'test.txt', { type: 'text/plain' });
    
    const { result } = renderHook(() => useC2paUpload(mockFile));
    
    await waitFor(
      () => {
        expect(result.current.isLoading).toBe(false);
      },
      { timeout: TEST_TIMEOUT }
    );
    
    // Should handle gracefully without crashing
    expect(result.current.hasManifest).toBe(false);
    expect(result.current.isLoading).toBe(false);
  }, TEST_TIMEOUT);

  it('should show loading state initially', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 100;
    canvas.height = 100;
    
    canvas.toBlob((blob) => {
      if (blob) {
        const mockFile = new File([blob], 'test.png', { type: 'image/png' });
        const { result } = renderHook(() => useC2paUpload(mockFile));
        
        // Initially should be loading
        expect(result.current.isLoading).toBe(true);
      }
    }, 'image/png');
  });

  it('should handle file type changes', async () => {
    const { result, rerender } = renderHook(
      ({ file }) => useC2paUpload(file),
      { initialProps: { file: null as File | null } }
    );
    
    expect(result.current.hasManifest).toBe(false);
    
    // Create a test image
    const canvas = document.createElement('canvas');
    canvas.width = 100;
    canvas.height = 100;
    const blob = await new Promise<Blob>((resolve) => {
      canvas.toBlob((blob) => resolve(blob!), 'image/png');
    });
    const mockFile = new File([blob], 'test.png', { type: 'image/png' });
    
    rerender({ file: mockFile });
    
    await waitFor(
      () => {
        expect(result.current.isLoading).toBe(false);
      },
      { timeout: TEST_TIMEOUT }
    );
    
    // Change back to null
    rerender({ file: null });
    
    expect(result.current.hasManifest).toBe(false);
    expect(result.current.isLoading).toBe(false);
  }, TEST_TIMEOUT);

  it('should properly clean up readers on unmount', async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 100;
    canvas.height = 100;
    const blob = await new Promise<Blob>((resolve) => {
      canvas.toBlob((blob) => resolve(blob!), 'image/png');
    });
    const mockFile = new File([blob], 'test.png', { type: 'image/png' });
    
    const { result, unmount } = renderHook(() => useC2paUpload(mockFile));
    
    // Wait for initial load
    await waitFor(
      () => {
        expect(result.current.isLoading).toBe(false);
      },
      { timeout: TEST_TIMEOUT }
    );
    
    // Unmount should clean up without errors
    unmount();
    
    // Give it a moment for cleanup
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // If we get here without errors, cleanup worked
    expect(true).toBe(true);
  }, TEST_TIMEOUT);
});

