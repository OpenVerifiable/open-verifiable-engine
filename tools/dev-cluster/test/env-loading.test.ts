import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync, writeFileSync, unlinkSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

describe('Environment Variable Loading', () => {
  const testEnvPath = join(tmpdir(), '.env.test');
  
  beforeEach(() => {
    // Clean up test file
    if (existsSync(testEnvPath)) {
      unlinkSync(testEnvPath);
    }
  });

  afterEach(() => {
    // Clean up test file
    if (existsSync(testEnvPath)) {
      unlinkSync(testEnvPath);
    }
  });

  it('should load variables from .env file', () => {
    // Create test .env file
    writeFileSync(testEnvPath, 'TEST_VAR=test-value\nNGROK_LOGTO_DOMAIN=test.ngrok.app\n');
    
    // Parse and load
    const content = readFileSync(testEnvPath, 'utf-8');
    const lines = content.split('\n');
    const loaded: Record<string, string> = {};
    
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      
      const match = trimmed.match(/^([^=]+)=(.*)$/);
      if (match) {
        const key = match[1]!.trim();
        let value = match[2]!.trim();
        
        if ((value.startsWith('"') && value.endsWith('"')) || 
            (value.startsWith("'") && value.endsWith("'"))) {
          value = value.slice(1, -1);
        }
        
        loaded[key] = value;
      }
    }
    
    expect(loaded['TEST_VAR']).toBe('test-value');
    expect(loaded['NGROK_LOGTO_DOMAIN']).toBe('test.ngrok.app');
  });

  it('should handle quoted values', () => {
    writeFileSync(testEnvPath, 'QUOTED_VAR="quoted value"\nSINGLE=\'single\'\n');
    
    const content = readFileSync(testEnvPath, 'utf-8');
    const lines = content.split('\n');
    const loaded: Record<string, string> = {};
    
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      
      const match = trimmed.match(/^([^=]+)=(.*)$/);
      if (match) {
        const key = match[1]!.trim();
        let value = match[2]!.trim();
        
        if ((value.startsWith('"') && value.endsWith('"')) || 
            (value.startsWith("'") && value.endsWith("'"))) {
          value = value.slice(1, -1);
        }
        
        loaded[key] = value;
      }
    }
    
    expect(loaded['QUOTED_VAR']).toBe('quoted value');
    expect(loaded['SINGLE']).toBe('single');
  });

  it('should skip comments and empty lines', () => {
    writeFileSync(testEnvPath, '# This is a comment\n\nVAR1=value1\n# Another comment\nVAR2=value2\n');
    
    const content = readFileSync(testEnvPath, 'utf-8');
    const lines = content.split('\n');
    const loaded: Record<string, string> = {};
    
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      
      const match = trimmed.match(/^([^=]+)=(.*)$/);
      if (match) {
        const key = match[1]!.trim();
        let value = match[2]!.trim();
        
        if ((value.startsWith('"') && value.endsWith('"')) || 
            (value.startsWith("'") && value.endsWith("'"))) {
          value = value.slice(1, -1);
        }
        
        loaded[key] = value;
      }
    }
    
    expect(loaded['VAR1']).toBe('value1');
    expect(loaded['VAR2']).toBe('value2');
    expect(loaded['# This is a comment']).toBeUndefined();
  });

  it('should handle values with equals signs', () => {
    writeFileSync(testEnvPath, 'COMPLEX_VAR=key1=value1&key2=value2\n');
    
    const content = readFileSync(testEnvPath, 'utf-8');
    const lines = content.split('\n');
    const loaded: Record<string, string> = {};
    
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      
      const match = trimmed.match(/^([^=]+)=(.*)$/);
      if (match) {
        const key = match[1]!.trim();
        let value = match[2]!.trim();
        
        if ((value.startsWith('"') && value.endsWith('"')) || 
            (value.startsWith("'") && value.endsWith("'"))) {
          value = value.slice(1, -1);
        }
        
        loaded[key] = value;
      }
    }
    
    expect(loaded['COMPLEX_VAR']).toBe('key1=value1&key2=value2');
  });
});

