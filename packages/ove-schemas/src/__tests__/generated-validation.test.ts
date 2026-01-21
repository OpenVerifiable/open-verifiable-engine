import { describe, it, expect } from 'vitest';
import {
  SCHEMAS,
  validateRiskFlag,
  assertRiskFlag,
  SchemaName,
} from '../generated/validation.js';
import type { RiskFlag } from '../generated/types.js';

describe('Generated Validation Helpers', () => {
  describe('SCHEMAS registry', () => {
    it('should export SCHEMAS constant', () => {
      expect(SCHEMAS).toBeDefined();
      expect(typeof SCHEMAS).toBe('object');
    });

    it('should contain RiskFlag schema', () => {
      expect(SCHEMAS.RiskFlag).toBeDefined();
      expect(SCHEMAS.RiskFlag).toHaveProperty('$schema');
      expect(SCHEMAS.RiskFlag).toHaveProperty('title', 'RiskFlag');
      expect(SCHEMAS.RiskFlag).toHaveProperty('type', 'object');
    });

    it('should have required properties in schema', () => {
      const schema = SCHEMAS.RiskFlag;
      expect(schema.required).toBeDefined();
      expect(Array.isArray(schema.required)).toBe(true);
    });
  });

  describe('validateRiskFlag', () => {
    it('should validate a valid risk flag', () => {
      const validFlag: RiskFlag = {
        flagId: 'test-flag',
        severity: 'warning',
        category: 'integrity',
        scope: 'public',
      };

      expect(validateRiskFlag(validFlag)).toBe(true);
    });

    it('should reject invalid risk flag (missing required fields)', () => {
      const invalidFlag = {
        severity: 'warning', // missing flagId, category, scope
      };

      expect(validateRiskFlag(invalidFlag)).toBe(false);
    });

    it('should reject invalid risk flag (wrong type)', () => {
      const invalidFlag = {
        flagId: 123, // should be string
        severity: 'warning',
        category: 'integrity',
        scope: 'public',
      };

      expect(validateRiskFlag(invalidFlag)).toBe(false);
    });

    it('should validate risk flag with optional fields', () => {
      const flag: RiskFlag = {
        flagId: 'test-flag',
        severity: 'critical',
        category: 'provenance',
        scope: 'private',
        details: 'Test details',
        metadata: { test: 'data' },
      };

      expect(validateRiskFlag(flag)).toBe(true);
    });
  });

  describe('assertRiskFlag', () => {
    it('should not throw for valid risk flag', () => {
      const validFlag: RiskFlag = {
        flagId: 'test-flag',
        severity: 'info',
        category: 'identity',
        scope: 'public',
      };

      expect(() => assertRiskFlag(validFlag)).not.toThrow();
    });

    it('should throw for invalid risk flag', () => {
      const invalidFlag = {
        severity: 'warning', // missing required fields
      };

      expect(() => assertRiskFlag(invalidFlag)).toThrow();
    });

    it('should throw with descriptive error message', () => {
      const invalidFlag = {
        flagId: 123, // wrong type
        severity: 'warning',
        category: 'integrity',
        scope: 'public',
      };

      expect(() => assertRiskFlag(invalidFlag)).toThrow(/Invalid RiskFlag/);
    });
  });

  describe('SchemaName type', () => {
    it('should allow accessing schema names', () => {
      const schemaName: SchemaName = 'RiskFlag';
      expect(SCHEMAS[schemaName]).toBeDefined();
    });
  });
});

