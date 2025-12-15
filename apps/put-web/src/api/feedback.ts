/**
 * Feedback API Client
 * Interfaces with the backend feedback endpoints
 */

export type FeedbackType = 'bug' | 'feature' | 'general' | 'verification';
export type FeedbackStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type FeedbackPriority = 'low' | 'medium' | 'high' | 'critical';

export interface FeedbackSubmission {
  type: FeedbackType;
  title: string;
  description: string;
  category?: string;
  priority?: FeedbackPriority;
  metadata?: Record<string, unknown>;
  entityId?: string;
}

export interface Feedback {
  id: string;
  type: FeedbackType;
  category?: string | null;
  title: string;
  description: string;
  status: FeedbackStatus;
  priority: FeedbackPriority;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface FeedbackListResponse {
  feedback: Feedback[];
  total: number;
  limit: number;
  offset: number;
}

export interface FeedbackListParams {
  status?: FeedbackStatus;
  type?: FeedbackType;
  limit?: number;
  offset?: number;
}

/**
 * Get the base API URL
 */
function getBaseUrl(): string {
  return import.meta.env.VITE_API_URL || 'http://localhost:3000';
}

/**
 * Get authentication token from Logto (if available)
 */
async function getAuthToken(): Promise<string | null> {
  try {
    // Try to get token from Logto if available
    const { useLogto } = await import('@logto/react');
    // Note: This is a simplified approach. In practice, you'd use the Logto hook
    // For now, we'll rely on the browser's fetch to include cookies/auth headers
    return null;
  } catch {
    return null;
  }
}

/**
 * Submit feedback
 */
export async function submitFeedback(
  feedback: FeedbackSubmission,
  authToken?: string | null
): Promise<{ id: string; status: string; message: string }> {
  const baseUrl = getBaseUrl();
  
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  // Add auth token if provided
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const response = await fetch(`${baseUrl}/api/v1/feedback`, {
    method: 'POST',
    headers,
    body: JSON.stringify(feedback),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `Failed to submit feedback: ${response.statusText}`);
  }

  return await response.json();
}

/**
 * List feedback
 */
export async function listFeedback(
  params: FeedbackListParams = {},
  authToken?: string | null
): Promise<FeedbackListResponse> {
  const baseUrl = getBaseUrl();
  
  const queryParams = new URLSearchParams();
  if (params.status) queryParams.append('status', params.status);
  if (params.type) queryParams.append('type', params.type);
  if (params.limit) queryParams.append('limit', params.limit.toString());
  if (params.offset) queryParams.append('offset', params.offset.toString());

  const headers: Record<string, string> = {};

  // Add auth token if provided
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const response = await fetch(`${baseUrl}/api/v1/feedback?${queryParams.toString()}`, {
    method: 'GET',
    headers,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `Failed to fetch feedback: ${response.statusText}`);
  }

  return await response.json();
}

/**
 * Get a single feedback item
 */
export async function getFeedback(
  id: string,
  authToken?: string | null
): Promise<Feedback> {
  const baseUrl = getBaseUrl();
  
  const headers: Record<string, string> = {};

  // Add auth token if provided
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const response = await fetch(`${baseUrl}/api/v1/feedback/${id}`, {
    method: 'GET',
    headers,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `Failed to fetch feedback: ${response.statusText}`);
  }

  return await response.json();
}

/**
 * Update feedback status
 */
export async function updateFeedback(
  id: string,
  updates: { status?: FeedbackStatus; priority?: FeedbackPriority },
  authToken: string
): Promise<{ id: string; status: string; message: string }> {
  const baseUrl = getBaseUrl();
  
  const response = await fetch(`${baseUrl}/api/v1/feedback/${id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${authToken}`,
    },
    body: JSON.stringify(updates),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `Failed to update feedback: ${response.statusText}`);
  }

  return await response.json();
}



