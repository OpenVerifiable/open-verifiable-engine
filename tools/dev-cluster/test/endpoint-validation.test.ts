import { describe, it, expect } from 'vitest';
import { validateEndpoint } from '../src/lib/endpoint-validation.js';

describe('Endpoint validation', () => {
  it('should reject localhost when external OAuth is enabled', () => {
    const result = validateEndpoint('http://localhost:3001', {
      hasExternalOAuth: true
    });
    
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/localhost.*not allowed|loopback.*not allowed/i);
  });
  
  it('should reject 127.0.0.1 when external OAuth is enabled', () => {
    const result = validateEndpoint('http://127.0.0.1:3001', {
      hasExternalOAuth: true
    });
    
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/loopback.*not allowed|localhost.*not allowed/i);
  });
  
  it('should reject ::1 when external OAuth is enabled', () => {
    const result = validateEndpoint('http://[::1]:3001', {
      hasExternalOAuth: true
    });
    
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/loopback.*not allowed/i);
  });
  
  it('should require https for public domains', () => {
    const result = validateEndpoint('http://test.ngrok.app');
    
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/https required/i);
  });
  
  it('should allow localhost with explicit flag', () => {
    const result = validateEndpoint('http://localhost:3001', {
      allowLocalhost: true
    });
    
    expect(result.valid).toBe(true);
  });
  
  it('should allow https ngrok URLs', () => {
    const result = validateEndpoint('https://test.ngrok.app');
    
    expect(result.valid).toBe(true);
    expect(result.warnings).toBeUndefined();
  });
  
  it('should allow https custom domains', () => {
    const result = validateEndpoint('https://auth.originvault.me');
    
    expect(result.valid).toBe(true);
  });
  
  it('should warn about localhost when not explicitly allowed', () => {
    const result = validateEndpoint('http://localhost:3001', {
      hasExternalOAuth: false
    });
    
    expect(result.valid).toBe(true);
    expect(result.warnings).toBeDefined();
    expect(result.warnings?.length).toBeGreaterThan(0);
    expect(result.warnings?.some(w => w.includes('localhost') || w.includes('external OAuth'))).toBe(true);
  });
  
  it('should reject private IP ranges', () => {
    const result = validateEndpoint('http://192.168.1.1:3001', {
      hasExternalOAuth: true
    });
    
    // Private IPs should be rejected for external OAuth
    expect(result.valid).toBe(false);
  });
  
  it('should accept valid public URLs', () => {
    const validUrls = [
      'https://test.ngrok.app',
      'https://auth.example.com',
      'https://subdomain.example.com:443'
    ];
    
    validUrls.forEach(url => {
      const result = validateEndpoint(url);
      expect(result.valid).toBe(true);
    });
  });
});

