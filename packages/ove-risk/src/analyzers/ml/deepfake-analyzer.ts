import { RiskFlag } from '@ove/schemas';

/**
 * Deepfake detection result from ML service
 */
export interface DeepfakeResult {
  confidence: number;  // 0-1 confidence score
  isAIGenerated: boolean;
  model?: string;  // Detected AI model if applicable
}

/**
 * ML Analyzer for Deepfake Detection
 * Story 4.6: Deepfake Detection Integration
 * 
 * Calls external ML service (plugin-deepfake-detector) to detect deepfakes.
 * This is a stub/integration point for Epic 10.
 */
export class DeepfakeAnalyzer {
  /**
   * Call external ML service for deepfake detection
   * Integration point for plugin-deepfake-detector (Epic 10)
   */
  private async callDeepfakeDetector(
    assetBuffer: Buffer,
    mimeType: string,
    pluginManager?: unknown  // PluginManager from engine-core
  ): Promise<DeepfakeResult | null> {
    if (!pluginManager) {
      // Plugin manager not available - return null (no detection)
      return null;
    }

    try {
      // Call plugin-deepfake-detector via PluginManager
      // This will be implemented in Epic 10
      // Type assertion needed because pluginManager is unknown
      const manager = pluginManager as { callPlugin?: (name: string, params: unknown) => Promise<unknown> };
      if (!manager.callPlugin) {
        return null;
      }
      const result = await manager.callPlugin('deepfake-detector', {
        buffer: assetBuffer,
        mimeType
      });

      const resultData = result as { confidence?: number; isAIGenerated?: boolean; model?: string };
      return {
        confidence: resultData.confidence || 0,
        isAIGenerated: resultData.isAIGenerated || false,
        model: resultData.model
      };
    } catch (error) {
      console.error('Error calling deepfake detector:', error);
      return null;
    }
  }

  /**
   * Analyze asset for deepfake/AI generation
   */
  async analyze(
    assetBuffer: Buffer,
    mimeType: string,
    pluginManager?: unknown
  ): Promise<RiskFlag[]> {
    const flags: RiskFlag[] = [];

    // Only analyze images and videos
    if (!mimeType.startsWith('image/') && !mimeType.startsWith('video/')) {
      return flags;
    }

    const result = await this.callDeepfakeDetector(assetBuffer, mimeType, pluginManager);

    if (!result) {
      // ML service unavailable - no flag (graceful degradation)
      return flags;
    }

    // Flag high-confidence AI generation
    if (result.isAIGenerated && result.confidence > 0.8) {
      flags.push({
        flagId: 'ai_generated_high_confidence',
        severity: 'warning',
        category: 'integrity',
        scope: 'public',
        details: `AI-generated content detected with ${(result.confidence * 100).toFixed(1)}% confidence${result.model ? ` (model: ${result.model})` : ''}`,
        metadata: {
          isAIGenerated: true,
          confidence: result.confidence,
          model: result.model || undefined
        }
      });
    } else if (result.isAIGenerated && result.confidence > 0.5) {
      flags.push({
        flagId: 'ai_generated_moderate_confidence',
        severity: 'info',
        category: 'integrity',
        scope: 'public',
        details: `Possible AI-generated content detected with ${(result.confidence * 100).toFixed(1)}% confidence`,
        metadata: {
          isAIGenerated: true,
          confidence: result.confidence,
          model: result.model || undefined
        }
      });
    }

    return flags;
  }
}

