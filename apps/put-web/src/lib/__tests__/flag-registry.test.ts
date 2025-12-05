import { describe, it, expect } from 'vitest';
import {
  getFlagDefinition,
  getAllFlagDefinitions,
  getFlagsByCategory,
  getFlagsBySeverity,
  localizeFlag,
  getFlagDisplayName,
  type FlagDefinition,
  type FlagCategory,
  type FlagSeverity,
} from '../flag-registry';

describe('flag-registry', () => {
  describe('getFlagDefinition', () => {
    it('should return flag definition for known OVE flags', () => {
      const flag = getFlagDefinition('initial_c2pa_missing');
      
      expect(flag).toBeDefined();
      expect(flag?.flagId).toBe('initial_c2pa_missing');
      expect(flag?.namespace).toBe('ove');
      expect(flag?.name.en).toBe('C2PA Manifest Missing');
      expect(flag?.severity).toBe('warning');
      expect(flag?.category).toBe('provenance');
    });

    it('should return flag definition for device_unverified', () => {
      const flag = getFlagDefinition('device_unverified');
      
      expect(flag).toBeDefined();
      expect(flag?.flagId).toBe('device_unverified');
      expect(flag?.severity).toBe('info');
      expect(flag?.category).toBe('identity');
    });

    it('should return flag definition for duplicate_detected', () => {
      const flag = getFlagDefinition('duplicate_detected');
      
      expect(flag).toBeDefined();
      expect(flag?.flagId).toBe('duplicate_detected');
      expect(flag?.severity).toBe('warning');
      expect(flag?.category).toBe('integrity');
    });

    it('should return undefined for unknown flags', () => {
      const flag = getFlagDefinition('unknown_flag_id');
      
      expect(flag).toBeUndefined();
    });

    it('should create fallback definition for external flags with DID format', () => {
      const flag = getFlagDefinition('did:cheqd:mainnet:resource:external:flag:test', {
        severity: 'critical',
        category: 'provenance',
        details: 'External flag description',
      });
      
      expect(flag).toBeDefined();
      expect(flag?.namespace).toBe('external');
      expect(flag?.severity).toBe('critical');
      expect(flag?.category).toBe('provenance');
      expect(flag?.description.en).toContain('External flag');
    });

    it('should create fallback definition for namespaced flags', () => {
      const flag = getFlagDefinition('custom-namespace:custom_flag', {
        severity: 'warning',
        category: 'identity',
      });
      
      expect(flag).toBeDefined();
      expect(flag?.namespace).toBe('custom-namespace');
      // Namespace should not be 'ove' for external flags
      expect(flag?.namespace).not.toBe('ove');
    });

    it('should handle flags with registry reference', () => {
      const flag = getFlagDefinition('initial_c2pa_missing');
      
      expect(flag?.registryReference).toBeDefined();
      expect(flag?.registryReference).toContain('did:cheqd');
    });
  });

  describe('getAllFlagDefinitions', () => {
    it('should return all flag definitions', () => {
      const flags = getAllFlagDefinitions();
      
      expect(flags.length).toBeGreaterThan(0);
      expect(Array.isArray(flags)).toBe(true);
    });

    it('should return flags with all required properties', () => {
      const flags = getAllFlagDefinitions();
      
      flags.forEach(flag => {
        expect(flag.flagId).toBeDefined();
        expect(flag.name).toBeDefined();
        expect(flag.name.en).toBeDefined();
        expect(flag.description).toBeDefined();
        expect(flag.severity).toBeDefined();
        expect(flag.category).toBeDefined();
        expect(flag.scope).toBeDefined();
      });
    });

    it('should include known flags', () => {
      const flags = getAllFlagDefinitions();
      const flagIds = flags.map(f => f.flagId);
      
      expect(flagIds).toContain('initial_c2pa_missing');
      expect(flagIds).toContain('device_unverified');
      expect(flagIds).toContain('duplicate_detected');
    });
  });

  describe('getFlagsByCategory', () => {
    it('should return flags for provenance category', () => {
      const flags = getFlagsByCategory('provenance');
      
      expect(flags.length).toBeGreaterThan(0);
      flags.forEach(flag => {
        expect(flag.category).toBe('provenance');
      });
    });

    it('should return flags for integrity category', () => {
      const flags = getFlagsByCategory('integrity');
      
      expect(flags.length).toBeGreaterThan(0);
      flags.forEach(flag => {
        expect(flag.category).toBe('integrity');
      });
    });

    it('should return flags for identity category', () => {
      const flags = getFlagsByCategory('identity');
      
      expect(flags.length).toBeGreaterThan(0);
      flags.forEach(flag => {
        expect(flag.category).toBe('identity');
      });
    });

    it('should return empty array for non-existent category', () => {
      // TypeScript would prevent this, but test runtime behavior
      const flags = getFlagsByCategory('nonexistent' as FlagCategory);
      
      expect(flags).toEqual([]);
    });
  });

  describe('getFlagsBySeverity', () => {
    it('should return flags for warning severity', () => {
      const flags = getFlagsBySeverity('warning');
      
      expect(flags.length).toBeGreaterThan(0);
      flags.forEach(flag => {
        expect(flag.severity).toBe('warning');
      });
    });

    it('should return flags for info severity', () => {
      const flags = getFlagsBySeverity('info');
      
      expect(flags.length).toBeGreaterThan(0);
      flags.forEach(flag => {
        expect(flag.severity).toBe('info');
      });
    });

    it('should return flags for critical severity', () => {
      const flags = getFlagsBySeverity('critical');
      
      flags.forEach(flag => {
        expect(flag.severity).toBe('critical');
      });
    });

    it('should return flags for pass severity', () => {
      const flags = getFlagsBySeverity('pass');
      
      flags.forEach(flag => {
        expect(flag.severity).toBe('pass');
      });
    });
  });

  describe('localizeFlag', () => {
    it('should return English localization by default', () => {
      const flag = getFlagDefinition('initial_c2pa_missing')!;
      const localized = localizeFlag(flag);
      
      expect(localized.name).toBe('C2PA Manifest Missing');
      expect(localized.description).toBeDefined();
    });

    it('should return English localization when requested', () => {
      const flag = getFlagDefinition('initial_c2pa_missing')!;
      const localized = localizeFlag(flag, 'en');
      
      expect(localized.name).toBe('C2PA Manifest Missing');
    });

    it('should return Spanish localization when available', () => {
      const flag = getFlagDefinition('initial_c2pa_missing')!;
      const localized = localizeFlag(flag, 'es');
      
      expect(localized.name).toBe('Manifiesto C2PA Falta');
      expect(localized.description).toBeDefined();
    });

    it('should fallback to English for unsupported language', () => {
      const flag = getFlagDefinition('initial_c2pa_missing')!;
      const localized = localizeFlag(flag, 'zh');
      
      expect(localized.name).toBe('C2PA Manifest Missing');
    });

    it('should include remediation when available', () => {
      const flag = getFlagDefinition('initial_c2pa_missing')!;
      const localized = localizeFlag(flag);
      
      expect(localized.remediation).toBeDefined();
    });
  });

  describe('getFlagDisplayName', () => {
    it('should return display name for known flag', () => {
      const name = getFlagDisplayName('initial_c2pa_missing');
      
      expect(name).toBe('C2PA Manifest Missing');
    });

    it('should return display name in specified language', () => {
      const name = getFlagDisplayName('initial_c2pa_missing', 'es');
      
      expect(name).toBe('Manifiesto C2PA Falta');
    });

    it('should return formatted name for unknown flag', () => {
      const name = getFlagDisplayName('unknown_flag_id');
      
      expect(name).toBe('Unknown Flag Id');
    });

    it('should return "Unknown Flag" for undefined', () => {
      const name = getFlagDisplayName(undefined);
      
      expect(name).toBe('Unknown Flag');
    });

    it('should format flag IDs with underscores', () => {
      const name = getFlagDisplayName('device_unverified');
      
      expect(name).toBe('Device Unverified');
    });
  });

  describe('flag properties', () => {
    it('should have valid severity values', () => {
      const flags = getAllFlagDefinitions();
      const validSeverities: FlagSeverity[] = ['pass', 'info', 'warning', 'critical'];
      
      flags.forEach(flag => {
        expect(validSeverities).toContain(flag.severity);
      });
    });

    it('should have valid category values', () => {
      const flags = getAllFlagDefinitions();
      const validCategories: FlagCategory[] = ['provenance', 'integrity', 'identity', 'graph', 'ai'];
      
      flags.forEach(flag => {
        expect(validCategories).toContain(flag.category);
      });
    });

    it('should have valid scope values', () => {
      const flags = getAllFlagDefinitions();
      
      flags.forEach(flag => {
        expect(['public', 'private']).toContain(flag.scope);
      });
    });

    it('should have evidence schema when defined', () => {
      const flag = getFlagDefinition('initial_c2pa_missing')!;
      
      expect(flag.evidenceSchema).toBeDefined();
      expect(flag.evidenceSchema?.type).toBeDefined();
      expect(flag.evidenceSchema?.fields).toBeDefined();
    });
  });
});

