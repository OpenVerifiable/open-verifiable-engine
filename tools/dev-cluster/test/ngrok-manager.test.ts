import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NgrokManager } from '../src/lib/ngrok-manager.js';

describe('NgrokManager', () => {
  let manager: NgrokManager;
  
  beforeEach(() => {
    manager = new NgrokManager();
  });
  
  afterEach(async () => {
    await manager.shutdownAll();
  });

  it('should start Logto tunnel with static domain', async () => {
    const authtoken = process.env.NGROK_AUTHTOKEN;
    if (!authtoken) {
      console.log('Skipping test - NGROK_AUTHTOKEN not set');
      return;
    }
    
    const domain = process.env.NGROK_LOGTO_DOMAIN || 'test-logto.ngrok.app';
    const url = await manager.startLogtoTunnel(authtoken, domain);
    
    expect(url).toContain(domain);
    expect(url).toMatch(/^https:\/\//);
  }, 30000);

  it('should verify tunnel is accessible', async () => {
    const authtoken = process.env.NGROK_AUTHTOKEN;
    if (!authtoken) {
      console.log('Skipping test - NGROK_AUTHTOKEN not set');
      return;
    }
    
    const domain = process.env.NGROK_LOGTO_DOMAIN;
    if (!domain) {
      console.log('Skipping test - NGROK_LOGTO_DOMAIN not set');
      return;
    }
    
    const url = await manager.startLogtoTunnel(authtoken, domain);
    
    // Verify tunnel responds (even if no service behind it yet)
    const isAccessible = await manager.verifyTunnelAccessible(url);
    expect(isAccessible).toBe(true);
  }, 30000);

  it('should shutdown all tunnels', async () => {
    const authtoken = process.env.NGROK_AUTHTOKEN;
    if (!authtoken) {
      console.log('Skipping test - NGROK_AUTHTOKEN not set');
      return;
    }
    
    await manager.startLogtoTunnel(authtoken);
    expect(manager.hasActiveTunnels()).toBe(true);
    
    await manager.shutdownAll();
    
    // Tunnels should be null after shutdown
    expect(manager.hasActiveTunnels()).toBe(false);
  }, 30000);
});

