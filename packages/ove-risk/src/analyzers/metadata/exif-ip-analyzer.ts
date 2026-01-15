import { RiskFlag } from '@ove/schemas';
import type { AssetMetadata, GPSCoordinates, IPGeolocation } from '../../types/metadata.js';

/**
 * Analyzer for detecting mismatches between EXIF GPS data and uploader IP geolocation
 * Story 4.1: EXIF/IP Mismatch Detection
 */
export class ExifIpAnalyzer {
  /**
   * Extract GPS coordinates from EXIF data
   */
  private extractGPSFromExif(exif: Record<string, unknown>): GPSCoordinates | null {
    // EXIF GPS data can be in various formats
    // Common formats:
    // - GPSLatitude/GPSLongitude (decimal degrees)
    // - GPSLatitudeRef/GPSLongitudeRef with GPSLatitude/GPSLongitude (DMS format)
    // - exifr library may normalize to latitude/longitude
    
    const lat = exif.latitude || exif.GPSLatitude;
    const lon = exif.longitude || exif.GPSLongitude;
    
    if (typeof lat === 'number' && typeof lon === 'number') {
      return { latitude: lat, longitude: lon };
    }
    
    // Try DMS format (degrees, minutes, seconds)
    const latRef = exif.GPSLatitudeRef;
    const lonRef = exif.GPSLongitudeRef;
    const latDMS = exif.GPSLatitude as number[] | undefined;
    const lonDMS = exif.GPSLongitude as number[] | undefined;
    
    if (latDMS && lonDMS && Array.isArray(latDMS) && Array.isArray(lonDMS)) {
      const latDecimal = this.dmsToDecimal(latDMS, latRef === 'S' ? -1 : 1);
      const lonDecimal = this.dmsToDecimal(lonDMS, lonRef === 'W' ? -1 : 1);
      
      if (latDecimal !== null && lonDecimal !== null) {
        return { latitude: latDecimal, longitude: lonDecimal };
      }
    }
    
    return null;
  }

  /**
   * Convert degrees/minutes/seconds to decimal degrees
   */
  private dmsToDecimal(dms: number[], sign: number): number | null {
    if (dms.length < 3) return null;
    const [degrees, minutes, seconds] = dms;
    if (typeof degrees !== 'number' || typeof minutes !== 'number' || typeof seconds !== 'number') {
      return null;
    }
    return sign * (degrees + minutes / 60 + seconds / 3600);
  }

  /**
   * Resolve IP address to geolocation
   * Uses a simple service (can be replaced with MaxMind or similar)
   */
  private async resolveIPGeolocation(ipAddress: string): Promise<IPGeolocation | null> {
    // For now, use a free IP geolocation service
    // In production, use MaxMind GeoIP2 or similar
    try {
      // Skip private/local IPs
      if (this.isPrivateIP(ipAddress)) {
        return null;
      }

      const response = await fetch(`https://ipapi.co/${ipAddress}/json/`);
      if (!response.ok) {
        return null;
      }

      const data = await response.json() as Record<string, unknown>;
      if (data.error || !data.latitude || !data.longitude) {
        return null;
      }

      const latitude = typeof data.latitude === 'number' ? data.latitude : null;
      const longitude = typeof data.longitude === 'number' ? data.longitude : null;
      
      if (latitude === null || longitude === null) {
        return null;
      }

      return {
        latitude,
        longitude,
        country: typeof data.country_name === 'string' ? data.country_name : undefined,
        city: typeof data.city === 'string' ? data.city : undefined,
        accuracy: typeof data.accuracy === 'number' ? data.accuracy : 50 // Default to 50km if not provided
      };
    } catch {
      return null;
    }
  }

  /**
   * Check if IP is private/local
   */
  private isPrivateIP(ip: string): boolean {
    // IPv4 private ranges
    if (ip.startsWith('10.') || 
        ip.startsWith('172.16.') || 
        ip.startsWith('192.168.') ||
        ip === '127.0.0.1' ||
        ip === '::1' ||
        ip.startsWith('fc00:') ||
        ip.startsWith('fe80:')) {
      return true;
    }
    return false;
  }

  /**
   * Calculate distance between two coordinates using Haversine formula
   * Returns distance in kilometers
   */
  private calculateDistance(coord1: GPSCoordinates | IPGeolocation, coord2: GPSCoordinates | IPGeolocation): number {
    const R = 6371; // Earth's radius in km
    const dLat = this.degreesToRadians(coord2.latitude - coord1.latitude);
    const dLon = this.degreesToRadians(coord2.longitude - coord1.longitude);
    
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.degreesToRadians(coord1.latitude)) * 
      Math.cos(this.degreesToRadians(coord2.latitude)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private degreesToRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  /**
   * Analyze EXIF GPS vs IP geolocation mismatch
   */
  async analyze(metadata: AssetMetadata): Promise<RiskFlag[]> {
    const flags: RiskFlag[] = [];

    // Need both EXIF GPS and uploader IP
    if (!metadata.exif || !metadata.uploaderIP) {
      return flags;
    }

    const gpsCoords = this.extractGPSFromExif(metadata.exif);
    if (!gpsCoords) {
      return flags; // No GPS in EXIF, can't check mismatch
    }

    const ipGeo = await this.resolveIPGeolocation(metadata.uploaderIP);
    if (!ipGeo) {
      return flags; // Couldn't resolve IP, can't check mismatch
    }

    // Calculate distance
    const distance = this.calculateDistance(gpsCoords, ipGeo);

    // Flag if distance > 100km (as per Story 4.1 acceptance criteria)
    if (distance > 100) {
      flags.push({
        flagId: 'location_mismatch',
        severity: 'warning',
        category: 'identity',
        scope: 'public',
        details: `EXIF GPS location (${gpsCoords.latitude.toFixed(4)}, ${gpsCoords.longitude.toFixed(4)}) is ${distance.toFixed(1)}km away from upload location (${ipGeo.latitude.toFixed(4)}, ${ipGeo.longitude.toFixed(4)})`,
        metadata: {
          exifLatitude: gpsCoords.latitude,
          exifLongitude: gpsCoords.longitude,
          ipLatitude: ipGeo.latitude,
          ipLongitude: ipGeo.longitude,
          distanceKm: distance
        }
      });
    }

    return flags;
  }
}





