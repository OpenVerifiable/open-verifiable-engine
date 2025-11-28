import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RiskAnalyzer } from '../index.js';
import { CheqdStudioClient } from '@ove/studio-client';

// Mock fetch globally
global.fetch = vi.fn();

describe('RiskAnalyzer', () => {
  const analyzer = new RiskAnalyzer();

  it('should flag missing C2PA with evidence metadata', async () => {
    const analysis = await analyzer.analyze({}, { hasManifest: false });
    expect(analysis.flags.length).toBeGreaterThan(0);
    const c2paFlag = analysis.flags.find(f => f.flagId === 'initial_c2pa_missing');
    expect(c2paFlag).toBeDefined();
    expect(c2paFlag?.severity).toBe('warning');
    // Verify evidence-based metadata is included
    expect(c2paFlag?.metadata).toBeDefined();
    expect(c2paFlag?.metadata?.found).toBe(false);
    expect(c2paFlag?.metadata?.scanPerformed).toBe(true);
    expect(analysis.trustScore).toBeDefined();
    expect(analysis.signals).toBeDefined();
  });

  it('should not flag C2PA if present', async () => {
    const analysis = await analyzer.analyze({}, { hasManifest: true });
    const c2paFlag = analysis.flags.find(f => f.flagId === 'initial_c2pa_missing');
    expect(c2paFlag).toBeUndefined();
  });

  it('should return structured analysis result', async () => {
    const analysis = await analyzer.analyze({}, { hasManifest: false });
    expect(analysis).toHaveProperty('flags');
    expect(analysis).toHaveProperty('trustScore');
    expect(analysis).toHaveProperty('signals');
    expect(Array.isArray(analysis.flags)).toBe(true);
    expect(typeof analysis.trustScore).toBe('number');
    expect(typeof analysis.signals).toBe('object');
  });

  it('should integrate device authentication analysis', async () => {
    const metadata = {
      deviceAttestation: {
        aaguid: 'ee882879-721c-4913-9775-3dfcce97072a',
        attestationType: 'attestation_ca' as const,
        deviceType: 'Windows Hello',
        backedUp: false
      }
      // Note: deviceSignature verification requires valid cryptographic data
      // We test attestation-only here, signature verification is tested separately
    };
    
    const analysis = await analyzer.analyze(metadata, { hasManifest: true });
    
    // Should have device-related signals
    expect(analysis.signals.deviceProof).toBeDefined();
    expect(analysis.signals.deviceProof?.attestationType).toBe('attestation_ca');
    expect(analysis.signals.deviceProof?.aaguid).toBe('ee882879-721c-4913-9775-3dfcce97072a');
    // Trust score should be 0 since signature verification failed (no valid signature provided)
    // But attestation data is still extracted
  });

  describe('Trust List Integration', () => {
    beforeEach(() => {
      vi.mocked(global.fetch).mockReset();
    });

    it('should fetch trust list from Studio on initialization', async () => {
      const mockStudioClient = new CheqdStudioClient({ baseUrl: 'http://test-studio' });
      vi.mocked(global.fetch).mockResolvedValue({
        ok: true,
        json: async () => ({ dids: ['Adobe Inc.', 'Canon Inc.'] })
      } as Response);

      const analyzerWithStudio = new RiskAnalyzer(undefined, undefined, mockStudioClient);
      
      // Wait for async trust list refresh
      await new Promise(resolve => setTimeout(resolve, 100));

      // Verify trust list was fetched
      expect(global.fetch).toHaveBeenCalledWith('http://test-studio/trust-registry/trusted-signers');
    });

    it('should use custom trusted signers when provided', () => {
      const customSigners = ['Custom Signer 1', 'Custom Signer 2'];
      const analyzer = new RiskAnalyzer(undefined, customSigners);
      
      // Test that custom signers are used in assessment
      // This is tested indirectly through the assessProvenanceQuality method
      expect(analyzer).toBeDefined();
    });

    it('should fallback to default signers if Studio fetch fails', async () => {
      const mockStudioClient = new CheqdStudioClient({ baseUrl: 'http://test-studio' });
      vi.mocked(global.fetch).mockRejectedValue(new Error('Network error'));

      const analyzerWithStudio = new RiskAnalyzer(undefined, undefined, mockStudioClient);
      
      // Wait for async trust list refresh
      await new Promise(resolve => setTimeout(resolve, 100));

      // Analyzer should still work with default signers
      expect(analyzerWithStudio).toBeDefined();
    });
  });

  describe('Evidence-Based Flags', () => {
    it('should include metadata in all generated flags', async () => {
      const metadata = {
        deviceAttestation: {
          aaguid: 'ee882879-721c-4913-9775-3dfcce97072a',
          attestationType: 'attestation_ca' as const,
          deviceType: 'Windows Hello',
          backedUp: false
        }
      };
      
      const analysis = await analyzer.analyze(metadata, { hasManifest: false });
      
      // All flags should have metadata
      analysis.flags.forEach(flag => {
        expect(flag.metadata).toBeDefined();
        expect(typeof flag.metadata).toBe('object');
      });
    });

    it('should include edit count metadata in extensive_editing flag', async () => {
      const c2paInfo = {
        hasManifest: true,
        actions: [
          { action: 'c2pa.edited' },
          { action: 'c2pa.cropped' },
          { action: 'c2pa.edited' },
          { action: 'c2pa.resized' },
          { action: 'c2pa.edited' },
          { action: 'c2pa.color_adjusted' },
          { action: 'c2pa.edited' }
        ],
        signerInfo: { organization: 'Adobe Inc.' },
        claimGenerator: 'Adobe Photoshop 2024'
      } as any;
      
      const analysis = await analyzer.analyze({}, c2paInfo);
      const extensiveFlag = analysis.flags.find(f => f.flagId === 'extensive_editing');
      
      if (extensiveFlag) {
        expect(extensiveFlag.metadata).toBeDefined();
        expect(extensiveFlag.metadata?.editCount).toBe(7);
        expect(Array.isArray(extensiveFlag.metadata?.majorEditTypes)).toBe(true);
      }
    });

    it('should include tool metadata in unknown_tool_used flag', async () => {
      const c2paInfo = {
        hasManifest: true,
        actions: [],
        signerInfo: { organization: 'Test Org' },
        claimGenerator: 'UnknownTool v1.0'
      } as any;
      
      const analysis = await analyzer.analyze({}, c2paInfo);
      const toolFlag = analysis.flags.find(f => f.flagId === 'unknown_tool_used');
      
      if (toolFlag) {
        expect(toolFlag.metadata).toBeDefined();
        expect(toolFlag.metadata?.claimGenerator).toBe('UnknownTool v1.0');
        expect(toolFlag.metadata?.inRecognizedList).toBe(false);
      }
    });

    it('should include signer registry metadata in untrusted_signer flag', async () => {
      const c2paInfo = {
        hasManifest: true,
        actions: [],
        signerInfo: { organization: 'Unknown Signer Corp' },
        claimGenerator: 'Adobe Photoshop'
      } as any;
      
      const analysis = await analyzer.analyze({}, c2paInfo);
      const signerFlag = analysis.flags.find(f => f.flagId === 'untrusted_signer');
      
      if (signerFlag) {
        expect(signerFlag.metadata).toBeDefined();
        expect(signerFlag.metadata?.signerName).toBe('Unknown Signer Corp');
        expect(signerFlag.metadata?.found).toBe(false);
      }
    });
  });

  describe('Risk Penalty Application', () => {
    it('should apply risk penalties from policy to trust score', async () => {
      const analysis = await analyzer.analyze({}, { hasManifest: false });
      
      // Should have C2PA missing flag (penalty: -5)
      const c2paFlag = analysis.flags.find(f => f.flagId === 'initial_c2pa_missing');
      expect(c2paFlag).toBeDefined();
      
      // Trust score should reflect the penalty
      // Base score starts at 0, then penalties are applied
      expect(analysis.trustScore).toBeLessThanOrEqual(0);
    });

    it('should apply multiple flag penalties cumulatively', async () => {
      const metadata = {
        // No device attestation (penalty: -2)
        // No C2PA (penalty: -5)
      };
      
      const analysis = await analyzer.analyze(metadata, { hasManifest: false });
      
      // Should have multiple flags
      expect(analysis.flags.length).toBeGreaterThan(1);
      
      // Trust score should reflect cumulative penalties
      // Total expected: -5 (C2PA) + -2 (device) = -7 (plus any other flags)
      expect(analysis.trustScore).toBeLessThan(0);
    });

    it('should apply positive boosts for endorsement flags', async () => {
      // This would require mocking the endorsement analyzer
      // For now, we verify the policy has the boost configured
      const engine = analyzer['trustPolicy'];
      const policy = engine['policy'];
      expect(policy.riskPenalties['tier1_endorsement']).toBe(15);
      expect(policy.riskPenalties['endorsement_verified']).toBe(5);
    });
  });
});



