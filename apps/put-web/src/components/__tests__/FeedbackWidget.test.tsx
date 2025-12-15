import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { FeedbackWidget } from '../FeedbackWidget';
import * as logtoReact from '@logto/react';
import * as feedbackApi from '../../api/feedback';

// Mock @logto/react
vi.mock('@logto/react', () => ({
  useLogto: vi.fn(),
}));

// Mock feedback API
vi.mock('../../api/feedback', () => ({
  submitFeedback: vi.fn(),
}));

// Mock SurveyJS
vi.mock('survey-core', () => ({
  Model: vi.fn().mockImplementation((json) => ({
    onComplete: {
      add: vi.fn((callback) => {
        // Store callback for testing
        (Model as Record<string, unknown> & { lastCallback?: (data: unknown) => void }).lastCallback = callback;
      }),
    },
    clear: vi.fn(),
    data: {},
  })),
}));

vi.mock('survey-react-ui', () => ({
  Survey: vi.fn(() => <div data-testid="survey">Survey Component</div>),
}));

// Wrap component with providers
const renderWithProviders = (component: React.ReactElement) => {
  const theme = createTheme();
  return render(
    <ThemeProvider theme={theme}>
      {component}
    </ThemeProvider>
  );
};

describe('FeedbackWidget', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(logtoReact.useLogto).mockReturnValue({
      isAuthenticated: false,
      signIn: vi.fn(),
      getAccessToken: vi.fn().mockResolvedValue(null),
      signOut: vi.fn(),
      getIdTokenClaims: vi.fn(),
      isLoading: false,
      error: undefined,
    } as Partial<typeof useLogto>);
  });

  describe('rendering', () => {
    it('should render floating button when floating prop is true', () => {
      renderWithProviders(<FeedbackWidget floating type="general" />);
      
      const button = screen.getByRole('button', { name: /feedback/i });
      expect(button).toBeInTheDocument();
    });

    it('should render regular button when floating is false', () => {
      renderWithProviders(<FeedbackWidget floating={false} type="general" />);
      
      const button = screen.getByRole('button', { name: /feedback/i });
      expect(button).toBeInTheDocument();
    });

    it('should open dialog when button is clicked', async () => {
      const user = userEvent.setup();
      renderWithProviders(<FeedbackWidget floating type="general" />);
      
      const button = screen.getByRole('button', { name: /feedback/i });
      await user.click(button);

      await waitFor(() => {
        expect(screen.getByText(/general feedback/i)).toBeInTheDocument();
      });
    });
  });

  describe('feedback submission', () => {
    it('should submit feedback anonymously when not authenticated', async () => {
      const user = userEvent.setup();
      const mockSubmit = vi.mocked(feedbackApi.submitFeedback).mockResolvedValue({
        id: 'feedback-123',
        status: 'open',
        message: 'Feedback submitted successfully',
      });

      renderWithProviders(<FeedbackWidget floating type="general" />);
      
      const button = screen.getByRole('button', { name: /feedback/i });
      await user.click(button);

      await waitFor(() => {
        expect(screen.getByTestId('survey')).toBeInTheDocument();
      });

      // Simulate survey completion
      const { Model } = await import('survey-core');
      const callback = (Model as Record<string, unknown> & { lastCallback?: (data: unknown) => void }).lastCallback;
      if (callback) {
        callback({ data: { satisfaction: 'satisfied', title: 'Test', description: 'Test feedback' } });
      }

      await waitFor(() => {
        expect(mockSubmit).toHaveBeenCalled();
      });

      // Verify it was called without auth token
      expect(mockSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'general',
          title: 'Test',
          description: expect.stringContaining('Test feedback'),
        }),
        null
      );
    });

    it('should submit feedback with auth token when authenticated', async () => {
      const user = userEvent.setup();
      const mockToken = 'test-auth-token';
      
      vi.mocked(logtoReact.useLogto).mockReturnValue({
        isAuthenticated: true,
        signIn: vi.fn(),
        getAccessToken: vi.fn().mockResolvedValue(mockToken),
        signOut: vi.fn(),
        getIdTokenClaims: vi.fn(),
        isLoading: false,
        error: undefined,
      } as Partial<typeof useLogto>);

      const mockSubmit = vi.mocked(feedbackApi.submitFeedback).mockResolvedValue({
        id: 'feedback-123',
        status: 'open',
        message: 'Feedback submitted successfully',
      });

      renderWithProviders(<FeedbackWidget floating type="bug" />);
      
      const button = screen.getByRole('button', { name: /feedback/i });
      await user.click(button);

      await waitFor(() => {
        expect(screen.getByText(/report a bug/i)).toBeInTheDocument();
      });

      // Simulate survey completion
      const { Model } = await import('survey-core');
      const callback = (Model as Record<string, unknown> & { lastCallback?: (data: unknown) => void }).lastCallback;
      if (callback) {
        callback({ data: { title: 'Bug', description: 'Bug description', steps: 'Steps', severity: 'high' } });
      }

      await waitFor(() => {
        expect(mockSubmit).toHaveBeenCalled();
      });

      // Verify it was called with auth token
      expect(mockSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'bug',
          title: 'Bug',
        }),
        mockToken
      );
    });

    it('should show success message after submission', async () => {
      const user = userEvent.setup();
      
      vi.mocked(feedbackApi.submitFeedback).mockResolvedValue({
        id: 'feedback-123',
        status: 'open',
        message: 'Feedback submitted successfully',
      });

      renderWithProviders(<FeedbackWidget floating type="general" />);
      
      const button = screen.getByRole('button', { name: /feedback/i });
      await user.click(button);

      await waitFor(() => {
        expect(screen.getByTestId('survey')).toBeInTheDocument();
      });

      // Simulate survey completion
      const { Model } = await import('survey-core');
      const callback = (Model as Record<string, unknown> & { lastCallback?: (data: unknown) => void }).lastCallback;
      if (callback) {
        callback({ data: { satisfaction: 'satisfied', title: 'Test', description: 'Test' } });
      }

      await waitFor(() => {
        expect(screen.getByText(/thank you for your feedback/i)).toBeInTheDocument();
      });
    });

    it('should show error message on submission failure', async () => {
      const user = userEvent.setup();
      
      vi.mocked(feedbackApi.submitFeedback).mockRejectedValue(new Error('Submission failed'));

      renderWithProviders(<FeedbackWidget floating type="general" />);
      
      const button = screen.getByRole('button', { name: /feedback/i });
      await user.click(button);

      await waitFor(() => {
        expect(screen.getByTestId('survey')).toBeInTheDocument();
      });

      // Simulate survey completion
      const { Model } = await import('survey-core');
      const callback = (Model as Record<string, unknown> & { lastCallback?: (data: unknown) => void }).lastCallback;
      if (callback) {
        callback({ data: { satisfaction: 'satisfied', title: 'Test', description: 'Test' } });
      }

      await waitFor(() => {
        expect(screen.getByText(/submission failed/i)).toBeInTheDocument();
      });
    });
  });

  describe('survey types', () => {
    it('should show bug report survey for bug type', async () => {
      const user = userEvent.setup();
      renderWithProviders(<FeedbackWidget floating type="bug" />);
      
      const button = screen.getByRole('button', { name: /feedback/i });
      await user.click(button);

      await waitFor(() => {
        expect(screen.getByText(/report a bug/i)).toBeInTheDocument();
      });
    });

    it('should show feature request survey for feature type', async () => {
      const user = userEvent.setup();
      renderWithProviders(<FeedbackWidget floating type="feature" />);
      
      const button = screen.getByRole('button', { name: /feedback/i });
      await user.click(button);

      await waitFor(() => {
        expect(screen.getByText(/feature request/i)).toBeInTheDocument();
      });
    });

    it('should show verification survey for verification type', async () => {
      const user = userEvent.setup();
      renderWithProviders(<FeedbackWidget floating type="verification" />);
      
      const button = screen.getByRole('button', { name: /feedback/i });
      await user.click(button);

      await waitFor(() => {
        expect(screen.getByText(/verification feedback/i)).toBeInTheDocument();
      });
    });
  });

  describe('context metadata', () => {
    it('should include context metadata in submission', async () => {
      const user = userEvent.setup();
      const contextMetadata = {
        assetHash: 'abc123',
        c2paPresent: true,
      };

      const mockSubmit = vi.mocked(feedbackApi.submitFeedback).mockResolvedValue({
        id: 'feedback-123',
        status: 'open',
        message: 'Feedback submitted successfully',
      });

      renderWithProviders(
        <FeedbackWidget 
          floating 
          type="general" 
          contextMetadata={contextMetadata}
        />
      );
      
      const button = screen.getByRole('button', { name: /feedback/i });
      await user.click(button);

      await waitFor(() => {
        expect(screen.getByTestId('survey')).toBeInTheDocument();
      });

      // Simulate survey completion
      const { Model } = await import('survey-core');
      const callback = (Model as Record<string, unknown> & { lastCallback?: (data: unknown) => void }).lastCallback;
      if (callback) {
        callback({ data: { satisfaction: 'satisfied', title: 'Test', description: 'Test' } });
      }

      await waitFor(() => {
        expect(mockSubmit).toHaveBeenCalled();
      });

      // Verify metadata was included
      const callArgs = mockSubmit.mock.calls[0][0];
      expect(callArgs.metadata).toMatchObject(contextMetadata);
    });
  });
});



