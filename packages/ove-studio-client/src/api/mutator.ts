import axios, { AxiosRequestConfig, AxiosResponse } from 'axios';

export const customInstance = <T>(config: AxiosRequestConfig): Promise<T> => {
  const instance = axios.create({
    baseURL: process.env.CHEQD_STUDIO_API_URL || 'https://api.cheqd.io',
    timeout: 30000,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.CHEQD_STUDIO_API_KEY || '',
    },
  });

  return instance.request<T>(config).then((response: AxiosResponse<T>) => response.data);
};

export default customInstance;
