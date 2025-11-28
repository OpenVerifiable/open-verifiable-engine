import sharp from 'sharp';
import exifr from 'exifr';
import { bmvbhash } from 'blockhash-core';

export interface ImageAnalysis {
  pHash?: string;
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
      // pHash Calculation (using blockhash-core on resized/grey image)
      const image = sharp(buffer);
      const metadata = await image.metadata();
      
      analysis.width = metadata.width;
      analysis.height = metadata.height;
      analysis.format = metadata.format;

      // Resize to 16x16 for pHash, remove alpha
      const { data, info } = await image
        .resize(16, 16, { fit: 'fill' })
        .ensureAlpha() // ensure 4 channels
        .raw()
        .toBuffer({ resolveWithObject: true });

      // blockhash expects RGBA data
      const hash = bmvbhash({ width: info.width, height: info.height, data }, 8);
      analysis.pHash = hash;

    } catch {
      // Silently skip pHash for non-image files or invalid images
    }

    return analysis;
  }
}



