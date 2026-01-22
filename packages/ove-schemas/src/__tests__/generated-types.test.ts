import { describe, it, expectTypeOf } from 'vitest';
import type { 
  FormatSupportInfo,
  RiskFlag,
  C2PAConformanceConfiguration
} from '../generated/types.js';

describe('Generated Types', () => {
  it('should have correct FormatSupportInfo structure', () => {
    expectTypeOf<FormatSupportInfo>().toHaveProperty('status');
    expectTypeOf<FormatSupportInfo>().toHaveProperty('message');
  });

  it('should have correct RiskFlag structure', () => {
    expectTypeOf<RiskFlag>().toHaveProperty('flagId');
    expectTypeOf<RiskFlag>().toHaveProperty('severity');
    expectTypeOf<RiskFlag>().toHaveProperty('category');
  });

  it('should have correct C2PAConformanceConfiguration structure', () => {
    expectTypeOf<C2PAConformanceConfiguration>().toHaveProperty('product');
    expectTypeOf<C2PAConformanceConfiguration>().toHaveProperty('implementation');
    expectTypeOf<C2PAConformanceConfiguration>().toHaveProperty('security');
  });
});
