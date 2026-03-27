import { describe, it, expect } from 'vitest';

import { createOveMcpApp } from './index.js';

describe('ove-mcp-server', () => {
  it('creates MCP express app', () => {
    const app = createOveMcpApp();
    expect(app).toBeDefined();
    expect(typeof app.get).toBe('function');
  });
});
