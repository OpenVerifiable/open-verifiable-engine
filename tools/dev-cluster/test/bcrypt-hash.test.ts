import { describe, it, expect } from 'vitest';
import * as bcrypt from 'bcryptjs';

describe('bcryptjs hashing', () => {
  it('should hash and verify password', async () => {
    const password = 'test_password_123';
    const hash = await bcrypt.hash(password, 12);
    
    expect(hash).toBeDefined();
    expect(hash).not.toBe(password);
    expect(hash.length).toBeGreaterThan(50);
    
    // Verify the hash works
    const isValid = await bcrypt.compare(password, hash);
    expect(isValid).toBe(true);
  });
  
  it('should reject incorrect password', async () => {
    const password = 'correct_password';
    const hash = await bcrypt.hash(password, 12);
    
    const isValid = await bcrypt.compare('wrong_password', hash);
    expect(isValid).toBe(false);
  });
});

