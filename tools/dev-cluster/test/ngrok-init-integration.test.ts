import { describe, it, expect } from 'vitest';
import { DockerUtils } from '../src/lib/docker-utils.js';
import { join } from 'path';

describe('Ngrok Integration in ove init', () => {
  it('should configure Logto with working ngrok URL', async () => {
    // This test requires NGROK_AUTHTOKEN and NGROK_LOGTO_DOMAIN
    if (!process.env.NGROK_AUTHTOKEN || !process.env.NGROK_LOGTO_DOMAIN) {
      console.log('Skipping - ngrok not configured');
      return;
    }
    
    // The orchestrator should:
    // 1. Start ngrok
    // 2. Configure Logto with the tunnel URL
    // 3. Shutdown ngrok at the end
    
    const docker = new DockerUtils(join(process.cwd()));
    
    // Check Logto container has correct ENDPOINT
    const endpoint = await docker.exec('logto', ['printenv', 'ENDPOINT']);
    
    // Should be the ngrok domain, not 127.0.0.1
    expect(endpoint.trim()).toContain(process.env.NGROK_LOGTO_DOMAIN!);
    expect(endpoint.trim()).not.toContain('127.0.0.1');
  }, 60000);
});

