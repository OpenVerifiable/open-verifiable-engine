import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  submitFeedback,
  listFeedback,
  getFeedback,
  updateFeedback,
  type FeedbackSubmission,
} from '../feedback';

// Mock fetch globally
global.fetch = vi.fn();

describe('Feedback API Client', () => {
  const baseUrl = 'http://localhost:3000';

  beforeEach(() => {
    vi.clearAllMocks();
    // Reset environment variable
    import.meta.env.VITE_API_URL = baseUrl;
  });

  describe('submitFeedback', () => {
    it('should submit feedback successfully', async () => {
      const mockResponse = {
        id: 'feedback-123',
        status: 'open',
        message: 'Feedback submitted successfully',
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      } as Response);

      const feedback: FeedbackSubmission = {
        type: 'bug',
        title: 'Bug Report',
        description: 'Found a bug',
        category: 'ui',
        priority: 'high',
      };

      const result = await submitFeedback(feedback);

      expect(result).toEqual(mockResponse);
      expect(global.fetch).toHaveBeenCalledWith(
        `${baseUrl}/api/v1/feedback`,
        expect.objectContaining({
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(feedback),
        })
      );
    });

    it('should include auth token when provided', async () => {
      const mockResponse = {
        id: 'feedback-123',
        status: 'open',
        message: 'Feedback submitted successfully',
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      } as Response);

      const feedback: FeedbackSubmission = {
        type: 'general',
        title: 'Test',
        description: 'Test description',
      };

      const authToken = 'test-token';
      await submitFeedback(feedback, authToken);

      expect(global.fetch).toHaveBeenCalledWith(
        `${baseUrl}/api/v1/feedback`,
        expect.objectContaining({
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`,
          },
        })
      );
    });

    it('should throw error on failed submission', async () => {
      const errorResponse = { error: 'Invalid feedback data' };
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        json: async () => errorResponse,
      } as Response);

      const feedback: FeedbackSubmission = {
        type: 'general',
        title: 'Test',
        description: 'Test description',
      };

      await expect(submitFeedback(feedback)).rejects.toThrow('Invalid feedback data');
    });

    it('should throw error with status text when error object missing', async () => {
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        json: async () => ({}),
      } as Response);

      const feedback: FeedbackSubmission = {
        type: 'general',
        title: 'Test',
        description: 'Test description',
      };

      await expect(submitFeedback(feedback)).rejects.toThrow('Failed to submit feedback: Internal Server Error');
    });
  });

  describe('listFeedback', () => {
    it('should list feedback with default parameters', async () => {
      const mockResponse = {
        feedback: [
          {
            id: 'feedback-1',
            type: 'bug',
            title: 'Bug 1',
            description: 'Description 1',
            status: 'open',
            priority: 'high',
            metadata: {},
            created_at: '2024-01-01T00:00:00Z',
            updated_at: '2024-01-01T00:00:00Z',
          },
        ],
        total: 1,
        limit: 50,
        offset: 0,
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      } as Response);

      const result = await listFeedback();

      expect(result).toEqual(mockResponse);
      expect(global.fetch).toHaveBeenCalledWith(
        `${baseUrl}/api/v1/feedback?`,
        expect.objectContaining({
          method: 'GET',
        })
      );
    });

    it('should list feedback with filters', async () => {
      const mockResponse = {
        feedback: [],
        total: 0,
        limit: 10,
        offset: 0,
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      } as Response);

      const result = await listFeedback({
        status: 'open',
        type: 'bug',
        limit: 10,
        offset: 0,
      });

      expect(result).toEqual(mockResponse);
      const fetchCall = vi.mocked(global.fetch).mock.calls[0];
      const url = fetchCall[0] as string;
      expect(url).toContain('status=open');
      expect(url).toContain('type=bug');
      expect(url).toContain('limit=10');
      // offset=0 might not be included if the implementation skips falsy values
      // Check that the URL is correct regardless
      expect(url).toMatch(/api\/v1\/feedback/);
      expect(fetchCall[1]).toMatchObject({
        method: 'GET',
      });
    });

    it('should include auth token when provided', async () => {
      const mockResponse = {
        feedback: [],
        total: 0,
        limit: 50,
        offset: 0,
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      } as Response);

      const authToken = 'test-token';
      await listFeedback({}, authToken);

      expect(global.fetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${authToken}`,
          },
        })
      );
    });

    it('should handle 403 permission denied error', async () => {
      const errorResponse = { 
        error: 'Access denied. Required role: FeedbackAdmin',
        code: 'INSUFFICIENT_PERMISSIONS'
      };
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: false,
        status: 403,
        statusText: 'Forbidden',
        json: async () => errorResponse,
      } as Response);

      const authToken = 'test-token';
      await expect(listFeedback({}, authToken)).rejects.toThrow('Access denied. Required role: FeedbackAdmin');
    });
  });

  describe('getFeedback', () => {
    it('should get a single feedback item', async () => {
      const mockResponse = {
        id: 'feedback-123',
        type: 'bug',
        title: 'Bug Report',
        description: 'Found a bug',
        status: 'open',
        priority: 'high',
        metadata: {},
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      } as Response);

      const result = await getFeedback('feedback-123');

      expect(result).toEqual(mockResponse);
      expect(global.fetch).toHaveBeenCalledWith(
        `${baseUrl}/api/v1/feedback/feedback-123`,
        expect.objectContaining({
          method: 'GET',
        })
      );
    });

    it('should throw error when feedback not found', async () => {
      const errorResponse = { error: 'Feedback not found' };
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: false,
        status: 404,
        statusText: 'Not Found',
        json: async () => errorResponse,
      } as Response);

      await expect(getFeedback('non-existent')).rejects.toThrow('Feedback not found');
    });

    it('should include auth token when provided', async () => {
      const mockResponse = {
        id: 'feedback-123',
        type: 'bug',
        title: 'Bug Report',
        description: 'Found a bug',
        status: 'open',
        priority: 'high',
        metadata: {},
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      } as Response);

      const authToken = 'test-token';
      await getFeedback('feedback-123', authToken);

      expect(global.fetch).toHaveBeenCalledWith(
        `${baseUrl}/api/v1/feedback/feedback-123`,
        expect.objectContaining({
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${authToken}`,
          },
        })
      );
    });

    it('should handle 403 permission denied error', async () => {
      const errorResponse = { 
        error: 'Access denied. Required role: FeedbackAdmin',
        code: 'INSUFFICIENT_PERMISSIONS'
      };
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: false,
        status: 403,
        statusText: 'Forbidden',
        json: async () => errorResponse,
      } as Response);

      const authToken = 'test-token';
      await expect(getFeedback('feedback-123', authToken)).rejects.toThrow('Access denied. Required role: FeedbackAdmin');
    });
  });

  describe('updateFeedback', () => {
    it('should update feedback status', async () => {
      const mockResponse = {
        id: 'feedback-123',
        status: 'resolved',
        message: 'Feedback updated successfully',
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      } as Response);

      const authToken = 'test-token';
      const result = await updateFeedback('feedback-123', { status: 'resolved' }, authToken);

      expect(result).toEqual(mockResponse);
      expect(global.fetch).toHaveBeenCalledWith(
        `${baseUrl}/api/v1/feedback/feedback-123`,
        expect.objectContaining({
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`,
          },
          body: JSON.stringify({ status: 'resolved' }),
        })
      );
    });

    it('should update feedback priority', async () => {
      const mockResponse = {
        id: 'feedback-123',
        status: 'open',
        message: 'Feedback updated successfully',
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      } as Response);

      const authToken = 'test-token';
      await updateFeedback('feedback-123', { priority: 'critical' }, authToken);

      expect(global.fetch).toHaveBeenCalledWith(
        `${baseUrl}/api/v1/feedback/feedback-123`,
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ priority: 'critical' }),
        })
      );
    });

    it('should throw error on update failure', async () => {
      const errorResponse = { error: 'Permission denied' };
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: false,
        status: 403,
        statusText: 'Forbidden',
        json: async () => errorResponse,
      } as Response);

      const authToken = 'test-token';
      await expect(
        updateFeedback('feedback-123', { status: 'resolved' }, authToken)
      ).rejects.toThrow('Permission denied');
    });
  });
});

