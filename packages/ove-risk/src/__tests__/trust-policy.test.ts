import { describe, it, expect } from 'vitest';
import { TrustPolicyEngine } from '../trust-policy.js';

describe('TrustPolicyEngine', () => {
  const engine = new TrustPolicyEngine();

  it('calculates presence trust points', () => {
    const score = engine.calculatePresenceTrustPoints();
    expect(score).toBe(1);
  });

  it('calculates device binding points with bonuses', () => {
    const score = engine.calculateDeviceBindingTrustPoints({
      aaguid: 'adce0002-35bc-c60a-648b-0b25f1f05503', // YubiKey (+5)
      attestationType: 'attestation_ca' // (+5)
    });
    // Base (15) + YubiKey (5) + CA (5) = 25
    expect(score).toBe(25);
  });

  it('calculates upload trust points with bonuses', () => {
    const score = engine.calculateUploadTrustPoints({
      hasC2PA: true, // +3
      hasPerceptualHash: true // +2
    });
    // Base (5) + C2PA (3) + pHash (2) = 10
    expect(score).toBe(10);
  });

  it('validates policy configuration (invalid presence)', () => {
    const validation = engine.validateTrustPolicy({
        presence: { base: -1 },
        deviceBinding: { base: 15, aaguidBonus: {}, attestationBonus: {} },
        upload: { base: 5, c2paBonus: { min: 3, max: 8 } },
        anchoring: { bonus: 10 },
        riskPenalties: {}
    });
    expect(validation.isValid).toBe(false);
    expect(validation.errors).toContain('Presence base < 0');
  });

  it('validates policy configuration (invalid all)', () => {
    const validation = engine.validateTrustPolicy({
        presence: { base: -1 },
        deviceBinding: { base: -1, aaguidBonus: {}, attestationBonus: {} },
        upload: { base: -1, c2paBonus: { min: 3, max: 8 } },
        anchoring: { bonus: 10 },
        riskPenalties: {}
    });
    expect(validation.isValid).toBe(false);
    expect(validation.errors).toContain('Presence base < 0');
    expect(validation.errors).toContain('Device binding base < 0');
    expect(validation.errors).toContain('Upload base < 0');
  });

  it('validates policy configuration (valid)', () => {
    const validation = engine.validateTrustPolicy({
        presence: { base: 1 },
        deviceBinding: { base: 15, aaguidBonus: {}, attestationBonus: {} },
        upload: { base: 5, c2paBonus: { min: 3, max: 8 } },
        anchoring: { bonus: 10 },
        riskPenalties: {}
    });
    expect(validation.isValid).toBe(true);
    expect(validation.errors).toHaveLength(0);
  });

  it('validates policy configuration (invalid C2PA range)', () => {
    const validation = engine.validateTrustPolicy({
        presence: { base: 1 },
        deviceBinding: { base: 15, aaguidBonus: {}, attestationBonus: {} },
        upload: { base: 5, c2paBonus: { min: 10, max: 5 } }, // min > max
        anchoring: { bonus: 10 },
        riskPenalties: {}
    });
    expect(validation.isValid).toBe(false);
    expect(validation.errors).toContain('C2PA bonus min must be <= max');
  });

  it('validates policy configuration (invalid anchoring)', () => {
    const validation = engine.validateTrustPolicy({
        presence: { base: 1 },
        deviceBinding: { base: 15, aaguidBonus: {}, attestationBonus: {} },
        upload: { base: 5, c2paBonus: { min: 3, max: 8 } },
        anchoring: { bonus: -5 },
        riskPenalties: {}
    });
    expect(validation.isValid).toBe(false);
    expect(validation.errors).toContain('Anchoring bonus < 0');
  });

  describe('Risk Penalty Calculation', () => {
    it('should calculate risk penalty from flags', () => {
      const flags = [
        { flagId: 'initial_c2pa_missing' }, // -5
        { flagId: 'device_unverified' },  // -2
        { flagId: 'duplicate_detected' }   // -3
      ];
      
      const penalty = engine.calculateRiskPenalty(flags);
      expect(penalty).toBe(-10); // -5 + -2 + -3
    });

    it('should return 0 for unknown flags', () => {
      const flags = [
        { flagId: 'unknown_flag_id' }
      ];
      
      const penalty = engine.calculateRiskPenalty(flags);
      expect(penalty).toBe(0);
    });

    it('should handle positive boosts (endorsements)', () => {
      const flags = [
        { flagId: 'tier1_endorsement' } // +15
      ];
      
      const penalty = engine.calculateRiskPenalty(flags);
      expect(penalty).toBe(15);
    });

    it('should handle mixed penalties and boosts', () => {
      const flags = [
        { flagId: 'initial_c2pa_missing' }, // -5
        { flagId: 'tier1_endorsement' },    // +15
        { flagId: 'device_unverified' }      // -2
      ];
      
      const penalty = engine.calculateRiskPenalty(flags);
      expect(penalty).toBe(8); // -5 + 15 + -2
    });

    it('should have risk penalties configured for all known flags', () => {
      const policy = engine['policy'];
      const knownFlags = [
        'initial_c2pa_missing',
        'device_unverified',
        'duplicate_detected',
        'user_unauthenticated',
        'provenance_incomplete',
        'untrusted_signer',
        'editing_unknown',
        'extensive_editing',
        'major_edits_detected',
        'minor_edits_detected',
        'unknown_tool_used',
        'device_signature_invalid',
        'device_signing_change',
        'new_device_high_velocity',
        'device_unverified',
        'location_mismatch',
        'no_endorsements',
        'tier1_endorsement',
        'endorsement_verified',
        'ai_generated_high_confidence',
        'ai_generated_moderate_confidence',
        'high_velocity_upload'
      ];
      
      knownFlags.forEach(flagId => {
        expect(policy.riskPenalties).toHaveProperty(flagId);
        expect(typeof policy.riskPenalties[flagId]).toBe('number');
      });
    });
  });
});
