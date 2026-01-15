type NgrokTunnelLike = { url: () => string; close: () => Promise<void> };

export class NgrokManager {
  private logtoTunnel: NgrokTunnelLike | null = null;
  private backendTunnel: NgrokTunnelLike | null = null;
  private studioTunnel: NgrokTunnelLike | null = null;

  async startLogtoTunnel(authtoken: string, domain?: string): Promise<string> {
    // Dynamic import to avoid TypeScript compilation issues
    // @ts-ignore - @ngrok/ngrok types may not be available at compile time
    const ngrok = await import('@ngrok/ngrok') as { connect: (options: Record<string, unknown>) => Promise<NgrokTunnelLike> };
    
    const options: Record<string, unknown> = {
      addr: 3001,
      authtoken,
    };
    
    // Strip protocol from domain if present (ngrok expects just the domain name)
    let cleanDomain = domain;
    if (domain) {
      cleanDomain = domain.replace(/^https?:\/\//, '');
      options.domain = cleanDomain;
    }
    
    console.log(`   🔌 Starting Logto ngrok tunnel${cleanDomain ? ` (${cleanDomain})` : ''}...`);
    this.logtoTunnel = await ngrok.connect(options);
    const url = this.logtoTunnel!.url();
    console.log(`   ✅ Logto tunnel active: ${url}`);
    
    return url;
  }

  async verifyTunnelAccessible(url: string, maxAttempts: number = 10): Promise<boolean> {
    for (let i = 0; i < maxAttempts; i++) {
      try {
        const response = await fetch(url, { method: 'HEAD' });
        // Any response (even 404) means tunnel is accessible
        return true;
      } catch (error) {
        if (i < maxAttempts - 1) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }
    }
    return false;
  }

  hasActiveTunnels(): boolean {
    return !!(this.logtoTunnel || this.backendTunnel || this.studioTunnel);
  }

  async shutdownAll(): Promise<void> {
    console.log('   🔌 Shutting down ngrok tunnels...');
    
    if (this.logtoTunnel) {
      await this.logtoTunnel.close();
      this.logtoTunnel = null;
    }
    
    if (this.backendTunnel) {
      await this.backendTunnel.close();
      this.backendTunnel = null;
    }
    
    if (this.studioTunnel) {
      await this.studioTunnel.close();
      this.studioTunnel = null;
    }
    
    console.log('   ✅ Ngrok tunnels shut down');
  }
}

