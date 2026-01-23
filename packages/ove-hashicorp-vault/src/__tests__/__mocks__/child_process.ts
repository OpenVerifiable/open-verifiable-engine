/**
 * Mock for child_process.execSync
 * Used for testing Docker and Vault CLI operations
 */

import { vi } from 'vitest';

export const execSync = vi.fn();







