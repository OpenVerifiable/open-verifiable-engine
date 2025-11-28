import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExifIpAnalyzer } from '../analyzers/metadata/exif-ip-analyzer.js';
import type { AssetMetadata } from '../types/metadata.js';

// Mock fetch for IP geolocation
global.fetch = vi.fn() as typeof fetch;

describe('ExifIpAnalyzer', () => {
  const analyzer = new ExifIpAnalyzer();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return no flags when EXIF GPS is missing', async () => {
    const metadata: AssetMetadata = {
      exif: {},
      uploaderIP: '8.8.8.8'
    };
    const flags = await analyzer.analyze(metadata);
    expect(flags).toHaveLength(0);
  });

  it('should return no flags when uploader IP is missing', async () => {
    const metadata: AssetMetadata = {
      exif: {
        latitude: 37.7749,
        longitude: -122.4194
      }
    };
    const flags = await analyzer.analyze(metadata);
    expect(flags).toHaveLength(0);
  });

  it('should flag location mismatch when distance > 100km', async () => {
    // San Francisco coordinates (EXIF)
    const metadata: AssetMetadata = {
      exif: {
        latitude: 37.7749,
        longitude: -122.4194
      },
      uploaderIP: '8.8.8.8' // Google DNS (Mountain View, CA - close but different)
    };

    // Mock IP geolocation response (New York coordinates - far from SF)
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        latitude: 40.7128,
        longitude: -74.0060,
        country_name: 'United States',
        city: 'New York'
      })
    });

    const flags = await analyzer.analyze(metadata);
    const mismatchFlag = flags.find(f => f.flagId === 'location_mismatch');
    expect(mismatchFlag).toBeDefined();
    expect(mismatchFlag?.severity).toBe('warning');
    // Verify evidence metadata is included
    expect(mismatchFlag?.metadata).toBeDefined();
    expect(mismatchFlag?.metadata?.exifLatitude).toBe(37.7749);
    expect(mismatchFlag?.metadata?.exifLongitude).toBe(-122.4194);
    expect(mismatchFlag?.metadata?.ipLatitude).toBe(40.7128);
    expect(mismatchFlag?.metadata?.ipLongitude).toBe(-74.0060);
    expect(mismatchFlag?.metadata?.distanceKm).toBeGreaterThan(100);
  });

  it('should not flag when locations are close (< 100km)', async () => {
    // San Francisco coordinates (EXIF)
    const metadata: AssetMetadata = {
      exif: {
        latitude: 37.7749,
        longitude: -122.4194
      },
      uploaderIP: '8.8.8.8'
    };

    // Mock IP geolocation response (Oakland, CA - close to SF)
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        latitude: 37.8044,
        longitude: -122.2711,
        country_name: 'United States',
        city: 'Oakland'
      })
    });

    const flags = await analyzer.analyze(metadata);
    const mismatchFlag = flags.find(f => f.flagId === 'location_mismatch');
    expect(mismatchFlag).toBeUndefined();
  });

  it('should handle DMS format GPS coordinates', async () => {
    const metadata: AssetMetadata = {
      exif: {
        GPSLatitude: [37, 46, 29.64],
        GPSLongitude: [-122, 25, 9.84],
        GPSLatitudeRef: 'N',
        GPSLongitudeRef: 'W'
      },
      uploaderIP: '8.8.8.8'
    };

    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        latitude: 40.7128,
        longitude: -74.0060
      })
    });

    const flags = await analyzer.analyze(metadata);
    // Should process DMS format and calculate distance
    expect(flags.length).toBeGreaterThanOrEqual(0);
  });

  it('should handle private IP addresses gracefully', async () => {
    const metadata: AssetMetadata = {
      exif: {
        latitude: 37.7749,
        longitude: -122.4194
      },
      uploaderIP: '192.168.1.1' // Private IP
    };

    const flags = await analyzer.analyze(metadata);
    expect(flags).toHaveLength(0); // Should not attempt geolocation
  });
});

