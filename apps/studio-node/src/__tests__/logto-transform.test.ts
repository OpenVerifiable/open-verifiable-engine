import { describe, it, expect } from 'vitest';
import { logtoToStudioTransformer } from '../config/logto-transform.js';

describe('logtoToStudioTransformer', () => {
  it('should transform Logto webhook with user field', async () => {
    const input = {
      event: 'PostRegister',
      user: {
        id: 'user-123',
        primaryEmail: 'test@example.com',
        name: 'Test User',
      },
    };

    const result = await logtoToStudioTransformer.transform(input);

    expect(result).toEqual({
      id: 'user-123',
      primaryEmail: 'test@example.com',
      name: 'Test User',
    });
  });

  it('should transform Logto webhook with data field', async () => {
    const input = {
      event: 'PostRegister',
      data: {
        id: 'user-456',
        primaryEmail: 'another@example.com',
        name: 'Another User',
      },
    };

    const result = await logtoToStudioTransformer.transform(input);

    expect(result).toEqual({
      id: 'user-456',
      primaryEmail: 'another@example.com',
      name: 'Another User',
    });
  });

  it('should use email as name fallback when name is missing', async () => {
    const input = {
      event: 'PostRegister',
      user: {
        id: 'user-789',
        primaryEmail: 'no-name@example.com',
      },
    };

    const result = await logtoToStudioTransformer.transform(input);

    expect(result).toEqual({
      id: 'user-789',
      primaryEmail: 'no-name@example.com',
      name: 'no-name@example.com',
    });
  });

  it('should validate input schema', () => {
    expect(logtoToStudioTransformer.validate({
      event: 'PostRegister',
      user: { id: '123', primaryEmail: 'test@example.com' },
    })).toBe(true);

    expect(logtoToStudioTransformer.validate({
      event: 'PostRegister',
      data: { id: '123', primaryEmail: 'test@example.com' },
    })).toBe(true);

    expect(logtoToStudioTransformer.validate({
      event: 'PostRegister',
      userId: '123',
    })).toBe(true);

    expect(logtoToStudioTransformer.validate({
      invalid: 'data',
    })).toBe(false);
  });

  it('should throw error if user data is missing', async () => {
    const input = {
      event: 'PostRegister',
    };

    await expect(logtoToStudioTransformer.transform(input)).rejects.toThrow();
  });

  it('should throw error if required fields are missing', async () => {
    const input = {
      event: 'PostRegister',
      user: {
        id: 'user-123',
        // Missing primaryEmail
      },
    };

    await expect(logtoToStudioTransformer.transform(input)).rejects.toThrow();
  });
});


