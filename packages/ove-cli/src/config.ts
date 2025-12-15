// Configuration management functions (extracted for testability)

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';

export interface OVEConfig {
  adminUsername: string;
  adminPassword: string;
  logtoAppSecret?: string;
  spaAppId?: string;
  studioAppId?: string;
  studioAppSecret?: string;
  engineName?: string;
  initialized: boolean;
  lastReset?: string;
  stripeSecretKey?: string;
  stripeWebhookSecret?: string;
  sendGridApiKey?: string;
  sendGridFromEmail?: string;
  ngrokAuthtoken?: string;
  ngrokDomain?: string;
}

export const DEFAULT_CONFIG: OVEConfig = {
  adminUsername: 'admin',
  adminPassword: 'admin123',
  initialized: false
};

export function getConfigPath(engineRoot: string): string {
  return join(engineRoot, '.ove-config.json');
}

export function loadConfig(configPath: string): OVEConfig {
  if (existsSync(configPath)) {
    try {
      const content = readFileSync(configPath, 'utf-8');
      return JSON.parse(content);
    } catch (error) {
      throw new Error(`Failed to load config: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
  return { ...DEFAULT_CONFIG };
}

export function saveConfig(configPath: string, config: OVEConfig): void {
  try {
    writeFileSync(configPath, JSON.stringify(config, null, 2));
  } catch (error) {
    throw new Error(`Failed to save config: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

export function validateConfig(config: Partial<OVEConfig>): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  if (config.adminUsername !== undefined) {
    if (typeof config.adminUsername !== 'string' || config.adminUsername.length === 0) {
      errors.push('adminUsername must be a non-empty string');
    }
  }
  
  if (config.adminPassword !== undefined) {
    if (typeof config.adminPassword !== 'string' || config.adminPassword.length < 6) {
      errors.push('adminPassword must be at least 6 characters');
    }
  }
  
  if (config.initialized !== undefined) {
    if (typeof config.initialized !== 'boolean') {
      errors.push('initialized must be a boolean');
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

export function maskPassword(password: string): string {
  return '*'.repeat(password.length);
}

