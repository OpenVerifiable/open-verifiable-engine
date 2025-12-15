export interface StudioConfig {
  baseUrl: string;
  customerId?: string;
  accessToken?: string;
  getAccessToken?: () => Promise<string>;
  apiKey?: string;
}

let globalConfig: StudioConfig | null = null;

export function setStudioConfig(config: StudioConfig) {
  globalConfig = config;
}

export const customInstance = async <T>(
  config: RequestInit,
  url: string
): Promise<T> => {
  if (!globalConfig) {
    throw new Error('Studio config not set. Call setStudioConfig() first.');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(config.headers as Record<string, string>),
  };

  if (globalConfig.customerId) {
    headers['customer-id'] = globalConfig.customerId;
  }

  if (globalConfig.accessToken) {
    headers['Authorization'] = `Bearer ${globalConfig.accessToken}`;
  } else if (globalConfig.getAccessToken) {
    const token = await globalConfig.getAccessToken();
    headers['Authorization'] = `Bearer ${token}`;
  } else if (globalConfig.apiKey) {
    // Studio's APITokenUserInfoFetcher expects Bearer token format
    headers['Authorization'] = `Bearer ${globalConfig.apiKey}`;
    // Also keep x-api-key for backward compatibility
    (headers as Record<string, string>)['x-api-key'] = globalConfig.apiKey;
  }

  const fullUrl = `${globalConfig.baseUrl}${url}`;
  const response = await fetch(fullUrl, { ...config, headers });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Studio API error (${response.status}): ${text}`);
  }

  return response.json();
};
