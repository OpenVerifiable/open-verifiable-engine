import { describe, it, expect } from 'vitest';
import { standardTestConfig, standardCoverageThresholds } from './index.js';

describe('@ove/test-utils', () => {
  it('should export standardTestConfig', () => {
    expect(standardTestConfig).toBeDefined();
    expect(standardTestConfig.test).toBeDefined();
    expect(standardTestConfig.test.globals).toBe(true);
    expect(standardTestConfig.test.environment).toBe('node');
  });

  it('should export standardCoverageThresholds', () => {
    expect(standardCoverageThresholds).toBeDefined();
    expect(standardCoverageThresholds.statements).toBe(80);
    expect(standardCoverageThresholds.branches).toBe(75);
    expect(standardCoverageThresholds.functions).toBe(80);
    expect(standardCoverageThresholds.lines).toBe(80);
  });
});

