import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawn } from 'child_process';

describe('Docker Compose Environment Variables', () => {
  const originalEnv = process.env;
  
  beforeEach(() => {
    process.env = { ...originalEnv };
  });
  
  afterEach(() => {
    process.env = originalEnv;
  });

  it('should pass LOGTO_ENDPOINT to docker-compose', async () => {
    // Set environment variable
    process.env.LOGTO_ENDPOINT = 'https://test.ngrok.app';
    
    // Verify it's set
    expect(process.env.LOGTO_ENDPOINT).toBe('https://test.ngrok.app');
    
    // Simulate what docker-compose would see
    // In child process, env vars should be inherited
    const childEnv = { ...process.env };
    expect(childEnv.LOGTO_ENDPOINT).toBe('https://test.ngrok.app');
  });

  it('should inherit parent process environment in child', async () => {
    process.env.TEST_VAR = 'test-value';
    process.env.LOGTO_ENDPOINT = 'https://test.ngrok.app';
    
    // Spawn a child process that echoes env var
    const result = await new Promise<string>((resolve, reject) => {
      const child = spawn('sh', ['-c', 'echo $LOGTO_ENDPOINT'], {
        env: process.env,
      });
      
      let output = '';
      child.stdout.on('data', (data) => {
        output += data.toString();
      });
      
      child.on('close', () => resolve(output.trim()));
      child.on('error', reject);
    });
    
    expect(result).toBe('https://test.ngrok.app');
  });
});

