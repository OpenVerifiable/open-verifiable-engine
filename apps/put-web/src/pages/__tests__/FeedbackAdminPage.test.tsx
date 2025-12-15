import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { BrowserRouter } from 'react-router-dom';
import { FeedbackAdminPage } from '../FeedbackAdminPage';
import * as logtoReact from '@logto/react';
import * as feedbackApi from '../../api/feedback';

// Mock @logto/react
vi.mock('@logto/react', () => ({
  useLogto: vi.fn(),
}));

// Mock feedback API
vi.mock('../../api/feedback', () => ({
  listFeedback: vi.fn(),
  getFeedback: vi.fn(),
  updateFeedback: vi.fn(),
}));

// Mock react-router-dom
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => vi.fn(),
  };
});

// Wrap component with providers
const renderWithProviders = (component: React.ReactElement) => {
  const theme = createTheme();
  return render(
    <ThemeProvider theme={theme}>
      <BrowserRouter>
        {component}
      </BrowserRouter>
    </ThemeProvider>
  );
};

describe('FeedbackAdminPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should show sign in prompt when not authenticated', () => {
    vi.mocked(logtoReact.useLogto).mockReturnValue({
      isAuthenticated: false,
      signIn: vi.fn(),
      getAccessToken: vi.fn(),
    } as Partial<typeof useLogto>);

    renderWithProviders(<FeedbackAdminPage />);

    expect(screen.getByText(/Sign in to view feedback/i)).toBeInTheDocument();
    expect(screen.getByText(/You need to be signed in/i)).toBeInTheDocument();
  });

  it('should show permission error when user lacks FeedbackAdmin role', async () => {
    vi.mocked(logtoReact.useLogto).mockReturnValue({
      isAuthenticated: true,
      signIn: vi.fn(),
      getAccessToken: vi.fn().mockResolvedValue('test-token'),
    } as Partial<typeof useLogto>);

    vi.mocked(feedbackApi.listFeedback).mockRejectedValueOnce(
      new Error('Access denied. Required role: FeedbackAdmin')
    );

    renderWithProviders(<FeedbackAdminPage />);

    await waitFor(() => {
      expect(screen.getByText(/Access Denied/i)).toBeInTheDocument();
      expect(screen.getByText(/You do not have permission/i)).toBeInTheDocument();
    });
  });

  it('should load and display feedback list for FeedbackAdmin user', async () => {
    vi.mocked(logtoReact.useLogto).mockReturnValue({
      isAuthenticated: true,
      signIn: vi.fn(),
      getAccessToken: vi.fn().mockResolvedValue('test-token'),
    } as Partial<typeof useLogto>);

    const mockFeedback = {
      feedback: [
        {
          id: 'feedback-1',
          type: 'bug',
          title: 'Bug Report',
          description: 'Found a bug',
          status: 'open',
          priority: 'high',
          category: 'ui',
          metadata: {},
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z',
        },
        {
          id: 'feedback-2',
          type: 'feature',
          title: 'Feature Request',
          description: 'New feature',
          status: 'in_progress',
          priority: 'medium',
          category: null,
          metadata: {},
          created_at: '2024-01-02T00:00:00Z',
          updated_at: '2024-01-02T00:00:00Z',
        },
      ],
      total: 2,
      limit: 50,
      offset: 0,
    };

    vi.mocked(feedbackApi.listFeedback).mockResolvedValueOnce(mockFeedback);

    renderWithProviders(<FeedbackAdminPage />);

    await waitFor(() => {
      expect(screen.getByText(/Feedback Management/i)).toBeInTheDocument();
      expect(screen.getByText(/Bug Report/i)).toBeInTheDocument();
      expect(screen.getByText(/Feature Request/i)).toBeInTheDocument();
    });

    expect(feedbackApi.listFeedback).toHaveBeenCalledWith(
      {},
      'test-token'
    );
  });

  it('should filter feedback by status', async () => {
    vi.mocked(logtoReact.useLogto).mockReturnValue({
      isAuthenticated: true,
      signIn: vi.fn(),
      getAccessToken: vi.fn().mockResolvedValue('test-token'),
    } as Partial<typeof useLogto>);

    const mockFeedback = {
      feedback: [],
      total: 0,
      limit: 50,
      offset: 0,
    };

    vi.mocked(feedbackApi.listFeedback).mockResolvedValue(mockFeedback);

    renderWithProviders(<FeedbackAdminPage />);

    await waitFor(() => {
      expect(screen.getByText(/Feedback Management/i)).toBeInTheDocument();
    });

    // Find and click the status filter
    const statusSelect = screen.getByLabelText(/Status/i);
    await userEvent.click(statusSelect);

    // Select "open" status
    const openOption = screen.getByText(/Open/i);
    await userEvent.click(openOption);

    await waitFor(() => {
      expect(feedbackApi.listFeedback).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'open' }),
        'test-token'
      );
    });
  });

  it('should open view dialog when clicking view button', async () => {
    vi.mocked(logtoReact.useLogto).mockReturnValue({
      isAuthenticated: true,
      signIn: vi.fn(),
      getAccessToken: vi.fn().mockResolvedValue('test-token'),
    } as Partial<typeof useLogto>);

    const mockFeedback = {
      feedback: [
        {
          id: 'feedback-1',
          type: 'bug',
          title: 'Bug Report',
          description: 'Found a bug',
          status: 'open',
          priority: 'high',
          category: 'ui',
          metadata: { assetHash: 'abc123' },
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z',
        },
      ],
      total: 1,
      limit: 50,
      offset: 0,
    };

    const mockFeedbackDetail = {
      id: 'feedback-1',
      type: 'bug',
      title: 'Bug Report',
      description: 'Found a bug',
      status: 'open',
      priority: 'high',
      category: 'ui',
      metadata: { assetHash: 'abc123' },
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    };

    vi.mocked(feedbackApi.listFeedback).mockResolvedValueOnce(mockFeedback);
    vi.mocked(feedbackApi.getFeedback).mockResolvedValueOnce(mockFeedbackDetail);

    renderWithProviders(<FeedbackAdminPage />);

    await waitFor(() => {
      expect(screen.getByText(/Bug Report/i)).toBeInTheDocument();
    });

    // Find and click the view button (visibility icon)
    const viewButtons = screen.getAllByLabelText(/View Details/i);
    await userEvent.click(viewButtons[0]);

    await waitFor(() => {
      expect(screen.getByText(/Feedback Details/i)).toBeInTheDocument();
      expect(screen.getByDisplayValue(/Bug Report/i)).toBeInTheDocument();
      expect(screen.getByDisplayValue(/Found a bug/i)).toBeInTheDocument();
    });

    expect(feedbackApi.getFeedback).toHaveBeenCalledWith('feedback-1', 'test-token');
  });

  it('should open edit dialog and update feedback', async () => {
    vi.mocked(logtoReact.useLogto).mockReturnValue({
      isAuthenticated: true,
      signIn: vi.fn(),
      getAccessToken: vi.fn().mockResolvedValue('test-token'),
    } as Partial<typeof useLogto>);

    const mockFeedback = {
      feedback: [
        {
          id: 'feedback-1',
          type: 'bug',
          title: 'Bug Report',
          description: 'Found a bug',
          status: 'open',
          priority: 'high',
          category: 'ui',
          metadata: {},
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z',
        },
      ],
      total: 1,
      limit: 50,
      offset: 0,
    };

    vi.mocked(feedbackApi.listFeedback)
      .mockResolvedValueOnce(mockFeedback)
      .mockResolvedValueOnce({
        ...mockFeedback,
        feedback: [{
          ...mockFeedback.feedback[0],
          status: 'resolved',
        }],
      });

    vi.mocked(feedbackApi.updateFeedback).mockResolvedValueOnce({
      id: 'feedback-1',
      status: 'resolved',
      message: 'Feedback updated successfully',
    });

    renderWithProviders(<FeedbackAdminPage />);

    await waitFor(() => {
      expect(screen.getByText(/Bug Report/i)).toBeInTheDocument();
    });

    // Find and click the edit button
    const editButtons = screen.getAllByLabelText(/Edit Status/i);
    await userEvent.click(editButtons[0]);

    await waitFor(() => {
      expect(screen.getByText(/Edit Feedback/i)).toBeInTheDocument();
    });

    // Change status to resolved
    const statusSelect = screen.getByLabelText(/Status/i);
    await userEvent.click(statusSelect);
    const resolvedOption = screen.getByText(/Resolved/i);
    await userEvent.click(resolvedOption);

    // Click save
    const saveButton = screen.getByText(/Save/i);
    await userEvent.click(saveButton);

    await waitFor(() => {
      expect(feedbackApi.updateFeedback).toHaveBeenCalledWith(
        'feedback-1',
        { status: 'resolved' },
        'test-token'
      );
      // Should reload feedback list
      expect(feedbackApi.listFeedback).toHaveBeenCalledTimes(2);
    });
  });

  it('should handle error when loading feedback fails', async () => {
    vi.mocked(logtoReact.useLogto).mockReturnValue({
      isAuthenticated: true,
      signIn: vi.fn(),
      getAccessToken: vi.fn().mockResolvedValue('test-token'),
    } as Partial<typeof useLogto>);

    vi.mocked(feedbackApi.listFeedback).mockRejectedValueOnce(
      new Error('Network error')
    );

    renderWithProviders(<FeedbackAdminPage />);

    await waitFor(() => {
      expect(screen.getByText(/Network error/i)).toBeInTheDocument();
    });
  });
});



