import type { LogtoApiResponse } from './types.js';

/**
 * Logto API client for interacting with Logto Management API
 * Replaces logto-api-lib.sh
 */
export class LogtoApiClient {
  private accessToken?: string;

  constructor(private baseUrl: string = 'http://logto:3001') {}

  /**
   * Set the access token for API requests
   */
  setAccessToken(token: string): void {
    this.accessToken = token;
  }

  /**
   * Make an API request to Logto
   */
  async request<T = any>(
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
    endpoint: string,
    data?: any
  ): Promise<LogtoApiResponse<T>> {
    if (!this.accessToken) {
      throw new Error('Access token not set. Call setAccessToken() first.');
    }

    const url = `${this.baseUrl}/api${endpoint}`;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.accessToken}`,
      'Content-Type': 'application/json',
    };

    console.error(`  [API] ${method} ${endpoint}`);

    try {
      const response = await fetch(url, {
        method,
        headers,
        body: data ? JSON.stringify(data) : undefined,
      });

      let body: T;
      const contentType = response.headers.get('content-type');
      
      if (contentType?.includes('application/json')) {
        body = (await response.json()) as T;
      } else {
        body = (await response.text()) as T;
      }

      console.error(`  [API] Response: HTTP ${response.status}`);

      if (!response.ok) {
        console.error(`  [API] ❌ Error body:`, body);
      } else {
        console.error(`  [API] ✅ Success`);
      }

      // Log response body for debugging (truncate if too long)
      const bodyStr = typeof body === 'string' ? body : JSON.stringify(body);
      if (bodyStr.length < 500) {
        console.error(`  [API] Response body: ${bodyStr}`);
      } else {
        console.error(`  [API] Response body: ${bodyStr.substring(0, 200)}... (truncated)`);
      }

      return {
        body,
        statusCode: response.status,
      };
    } catch (error) {
      console.error(`  [API] ❌ Request failed:`, error);
      throw error;
    }
  }

  /**
   * GET request
   */
  async get<T = any>(endpoint: string): Promise<T> {
    const { body } = await this.request<T>('GET', endpoint);
    return body;
  }

  /**
   * POST request
   */
  async post<T = any>(endpoint: string, data: any): Promise<T> {
    const { body } = await this.request<T>('POST', endpoint, data);
    return body;
  }

  /**
   * PATCH request
   */
  async patch<T = any>(endpoint: string, data: any): Promise<T> {
    const { body } = await this.request<T>('PATCH', endpoint, data);
    return body;
  }

  /**
   * PUT request
   */
  async put<T = any>(endpoint: string, data: any): Promise<T> {
    const { body } = await this.request<T>('PUT', endpoint, data);
    return body;
  }

  /**
   * DELETE request
   */
  async delete(endpoint: string): Promise<void> {
    await this.request('DELETE', endpoint);
  }
}

/**
 * Get admin access token using bootstrapper app
 * Replaces get_access_token function from logto-bootstrap-lib.sh
 */
export async function getAccessToken(
  appId: string = 'bootstrapper',
  appSecret: string = 'bootstrapper_secret',
  baseUrl: string = 'http://logto:3001'
): Promise<string> {
  console.error('Getting admin access token using bootstrapper...');

  const response = await fetch(`${baseUrl}/oidc/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: appId,
      client_secret: appSecret,
      resource: 'https://default.logto.app/api',
      scope: 'all',
    }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    throw new Error(`Failed to get access token: ${response.status} ${errorText}`);
  }

  const data = (await response.json()) as { access_token?: string };

  if (!data.access_token) {
    console.error(`  [DEBUG] Token response: ${JSON.stringify(data)}`);
    console.error(`  [DEBUG] Attempted with APP_ID=${appId}, APP_SECRET=${appSecret}`);
    throw new Error('Could not get access token from bootstrapper');
  }

  console.error('✅ Access token obtained');
  console.error(`  [DEBUG] Access token length: ${data.access_token.length} characters`);

  return data.access_token;
}

/**
 * Wait for Logto to be fully ready
 */
export async function waitForLogto(
  baseUrl: string = 'http://logto:3001',
  maxAttempts: number = 90
): Promise<void> {
  console.error('Waiting for Logto API...');
  
  for (let i = 1; i <= maxAttempts; i++) {
    try {
      const response = await fetch(`${baseUrl}/oidc/.well-known/openid-configuration`);
      if (response.ok) {
        console.error('✅ Logto is ready');
        // Extra wait for full initialization
        await new Promise((resolve) => setTimeout(resolve, 10000));
        return;
      }
    } catch (error) {
      // Continue waiting
    }

    if (i === maxAttempts) {
      console.error('⚠️  Logto may not be fully ready, continuing anyway...');
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

/**
 * Wait for Studio to be ready
 */
export async function waitForStudio(
  studioUrl: string = 'http://studio:3000',
  maxAttempts: number = 30
): Promise<boolean> {
  console.error('  → Waiting for Studio to be ready...');
  console.error(`  [DEBUG] Checking Studio at: ${studioUrl}/swagger (no auth required)`);

  for (let i = 1; i <= maxAttempts; i++) {
    console.error(`  [DEBUG] Attempt ${i}/${maxAttempts}...`);
    
    try {
      const response = await fetch(`${studioUrl}/swagger`);
      if (response.ok) {
        console.error(`  ✅ Studio is ready at ${studioUrl}`);
        return true;
      }
    } catch (error) {
      // Continue waiting
    }

    if (i === maxAttempts) {
      console.error(`  ⚠️  Studio health check timeout after ${maxAttempts} attempts`);
      return false;
    }

    await new Promise((resolve) => setTimeout(resolve, 2000));
  }

  return false;
}

