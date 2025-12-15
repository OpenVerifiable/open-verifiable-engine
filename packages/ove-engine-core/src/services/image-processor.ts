import sharp from 'sharp';
import exifr from 'exifr';
import { bmvbhash } from 'blockhash-core';

export interface ImageAnalysis {
  pHash?: string;  // 16x16 perceptual hash (medium entropy, balanced) - primary hash for duplicate detection
  pHashSoft?: string;    // 8x8 perceptual hash (low entropy, fast matching)
  pHashPrecise?: string; // 24x24 perceptual hash (high entropy, precise matching)
  exif?: Record<string, unknown>;
  width?: number;
  height?: number;
  format?: string;
}

export class ImageProcessor {
  async analyze(buffer: Buffer, mimeType: string): Promise<ImageAnalysis> {
    if (!mimeType.startsWith('image/')) {
      return {};
    }

    const analysis: ImageAnalysis = {};

    try {
      // EXIF Extraction
      const exif = await exifr.parse(buffer);
      if (exif) {
        analysis.exif = exif;
      }
    } catch {
      // Silently skip EXIF for non-image files
    }

    try {
      // Perceptual Hash Calculation (using blockhash-core with multiple entropy levels)
      const image = sharp(buffer);
      const metadata = await image.metadata();
      
      analysis.width = metadata.width;
      analysis.height = metadata.height;
      analysis.format = metadata.format;

      // Generate three perceptual hashes with different entropy levels:
      // - Soft (8x8): Low entropy, fast matching, less precise
      // - Medium (16x16): Balanced entropy and precision
      // - Precise (24x24): High entropy, slower but more accurate

      // Soft hash (8x8 grid = 64 bits)
      const softImage = await image
        .clone()
        .resize(8, 8, { fit: 'fill' })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      analysis.pHashSoft = bmvbhash({ 
        width: softImage.info.width, 
        height: softImage.info.height, 
        data: softImage.data 
      }, 8); // 8x8 grid = 64 bits

      // Medium hash (16x16 grid = 256 bits) - primary hash stored as pHash
      const mediumImage = await image
        .clone()
        .resize(16, 16, { fit: 'fill' })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      analysis.pHash = bmvbhash({ 
        width: mediumImage.info.width, 
        height: mediumImage.info.height, 
        data: mediumImage.data 
      }, 16); // 16x16 grid = 256 bits

      // Precise hash (24x24 grid = 576 bits)
      const preciseImage = await image
        .clone()
        .resize(24, 24, { fit: 'fill' })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      analysis.pHashPrecise = bmvbhash({ 
        width: preciseImage.info.width, 
        height: preciseImage.info.height, 
        data: preciseImage.data 
      }, 24); // 24x24 grid = 576 bits

    } catch {
      // Silently skip pHash for non-image files or invalid images
    }

    return analysis;
  }
}



