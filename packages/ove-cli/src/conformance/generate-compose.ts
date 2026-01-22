/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Docker Compose Generator
 * 
 * Generates docker-compose.yml from conformance configuration.
 * Includes appropriate services based on security config.
 * 
 * @conformance C2PA Deployment Configuration
 */

import type { ConformanceConfig } from './fill-template.js';

/**
 * Check if Caddy should be included
 */
export function shouldIncludeCaddy(config: ConformanceConfig): boolean {
  return (config.security.hosting as any)?.tls?.provider === 'caddy';
}

/**
 * Check if HashiCorp Vault should be included
 */
export function shouldIncludeVault(config: ConformanceConfig): boolean {
  const method = config.security.keyStorage.method;
  return method === 'vault-kv' || method === 'vault-transit';
}

/**
 * Generate Caddyfile for TLS termination
 */
export function generateCaddyfile(config: ConformanceConfig): string {
  const tls = (config.security.hosting as any)?.tls;
  const tlsVersion = tls?.version || '1.3';
  
  return `# Caddyfile for ${config.product.name}
# Auto-generated C2PA conformance deployment

{
  auto_https on
}

c2pa.yourdomain.com {
  reverse_proxy c2pa-server:3000
  
  tls {
    protocols tls${tlsVersion}
  }
  
  log {
    output file /var/log/caddy/access.log
  }
}
`;
}

/**
 * Generate docker-compose.yml from config
 */
export function generateDockerCompose(config: ConformanceConfig): string {
  const includeCaddy = shouldIncludeCaddy(config);
  const includeVault = shouldIncludeVault(config);
  
  let compose = `# Docker Compose for ${config.product.name}
# Auto-generated from conformance configuration
# C2PA ${config.implementation.class} implementation, Level ${config.implementation.targetLevel}

version: '3.8'

services:
  c2pa-server:
    build: .
    container_name: c2pa-server
    ${includeCaddy ? 'expose:\n      - "3000"' : 'ports:\n      - "3000:3000"'}
    environment:
      - NODE_ENV=production
      - C2PA_CERT_PATH=/certs/certificate.pem
      - C2PA_KEY_PATH=/certs/private_key.encrypted.json
      - C2PA_KEY_PASSWORD=\${C2PA_KEY_PASSWORD}
      - C2PA_TSA_URL=\${C2PA_TSA_URL:-https://freetsa.org/tsr}`;

  if (includeVault) {
    compose += `
      - VAULT_ADDR=http://vault:8200
      - VAULT_TOKEN=\${VAULT_TOKEN}`;
  }

  compose += `
    volumes:
      - ./certs:/certs:ro
    restart: unless-stopped`;

  if (includeVault) {
    compose += `
    depends_on:
      - vault`;
  }

  if (includeCaddy) {
    compose += `\n\n  caddy:
    image: caddy:latest
    container_name: caddy
    ports:
      - "443:443"
      - "80:80"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy_data:/data
      - caddy_config:/config
    depends_on:
      - c2pa-server
    restart: unless-stopped`;
  }

  if (includeVault) {
    compose += `\n\n  vault:
    image: hashicorp/vault:latest
    container_name: vault
    ports:
      - "8200:8200"
    environment:
      - VAULT_DEV_ROOT_TOKEN_ID=\${VAULT_TOKEN:-dev-token}
      - VAULT_DEV_LISTEN_ADDRESS=0.0.0.0:8200
    cap_add:
      - IPC_LOCK
    volumes:
      - vault_data:/vault/data
    restart: unless-stopped
    command: server -dev`;
  }

  compose += `\n\nvolumes:`;
  
  if (includeCaddy) {
    compose += `\n  caddy_data:\n  caddy_config:`;
  }
  
  if (includeVault) {
    compose += `\n  vault_data:`;
  }

  compose += `\n`;
  
  return compose;
}

/**
 * Generate minimal docker-compose.yml (no extras)
 */
export function generateMinimalCompose(config: ConformanceConfig): string {
  return `# Minimal Docker Compose for ${config.product.name}
# No Caddy, no Vault - just C2PA server

version: '3.8'

services:
  c2pa-server:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - C2PA_CERT_PATH=/certs/certificate.pem
      - C2PA_KEY_PATH=/certs/private_key.encrypted.json
      - C2PA_KEY_PASSWORD=\${C2PA_KEY_PASSWORD}
    volumes:
      - ./certs:/certs:ro
    restart: unless-stopped
`;
}

