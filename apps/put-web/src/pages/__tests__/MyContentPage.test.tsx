import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { MyContentPage } from '../MyContentPage';
import * as logtoReact from '@logto/react';
import * as useDIDCommHook from '../../hooks/useDIDComm';
import type { UseLogtoReturn } from '@logto/react';

// Mock @logto/react
vi.mock('@logto/react', () => ({
  useLogto: vi.fn(),
}));

// Mock useDIDComm hook
vi.mock('../../hooks/useDIDComm', () => ({
  useDIDComm: vi.fn(),
}));

// Mock react-router-dom navigate
const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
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

describe('MyContentPage', () => {
  const mockSignIn = vi.fn();
  const mockGetAccessToken = vi.fn().mockResolvedValue(null);
  const mockListMyContent = vi.fn();
  const mockDidcommClient = {
    listMyContent: mockListMyContent,
    getClientDid: vi.fn().mockReturnValue('did:key:test'),
    isReady: vi.fn().mockReturnValue(true),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    // Default: DIDComm not ready
    vi.mocked(useDIDCommHook.useDIDComm).mockReturnValue({
      client: null,
      isReady: false,
      error: null,
    });
  });

  describe('when not authenticated', () => {
    it('should show sign in prompt', () => {
      vi.mocked(logtoReact.useLogto).mockReturnValue({
        isAuthenticated: false,
        signIn: mockSignIn,
        getAccessToken: mockGetAccessToken,
        signOut: vi.fn(),
        getIdTokenClaims: vi.fn(),
        isLoading: false,
        error: undefined,
      } as Partial<UseLogtoReturn>);

      renderWithProviders(<MyContentPage />);

      expect(screen.getByText('Sign in to view your content')).toBeInTheDocument();
      expect(screen.getByText(/You need to be signed in/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Sign In/i })).toBeInTheDocument();
    });

    it('should call signIn when sign in button is clicked', () => {
      vi.mocked(logtoReact.useLogto).mockReturnValue({
        isAuthenticated: false,
        signIn: mockSignIn,
        getAccessToken: mockGetAccessToken,
        signOut: vi.fn(),
        getIdTokenClaims: vi.fn(),
        isLoading: false,
        error: undefined,
      } as Partial<UseLogtoReturn>);

      renderWithProviders(<MyContentPage />);

      const signInButton = screen.getByRole('button', { name: /Sign In/i });
      signInButton.click();

      expect(mockSignIn).toHaveBeenCalledWith(`${window.location.origin}/auth/callback`);
    });
  });

  describe('when authenticated', () => {
    beforeEach(() => {
      vi.mocked(logtoReact.useLogto).mockReturnValue({
        isAuthenticated: true,
        signIn: mockSignIn,
        getAccessToken: vi.fn(),
        signOut: vi.fn(),
        getIdTokenClaims: vi.fn(),
        isLoading: false,
        error: undefined,
      } as Partial<UseLogtoReturn>);
    });

    it('should show loading state while DIDComm initializes', () => {
      vi.mocked(useDIDCommHook.useDIDComm).mockReturnValue({
        client: null,
        isReady: false,
        error: null,
      });

      renderWithProviders(<MyContentPage />);

      // Should show loading or wait for DIDComm
      expect(screen.queryByText('My Content')).not.toBeInTheDocument();
    });

    it('should display error when DIDComm fails to initialize', async () => {
      vi.mocked(useDIDCommHook.useDIDComm).mockReturnValue({
        client: null,
        isReady: false,
        error: 'DIDComm initialization failed',
      });

      renderWithProviders(<MyContentPage />);

      await waitFor(() => {
        expect(screen.getByText(/DIDComm not initialized/i)).toBeInTheDocument();
      });
    });

    it('should show loading state while fetching content via DIDComm', async () => {
      vi.mocked(useDIDCommHook.useDIDComm).mockReturnValue({
        client: mockDidcommClient as Record<string, unknown>,
        isReady: true,
        error: null,
      });

      mockListMyContent.mockImplementation(() => 
        new Promise(() => {}) // Never resolves to simulate loading
      );

      renderWithProviders(<MyContentPage />);

      await waitFor(() => {
        expect(screen.getByRole('progressbar')).toBeInTheDocument();
      });
    });

    it('should display empty state when user has no content', async () => {
      vi.mocked(useDIDCommHook.useDIDComm).mockReturnValue({
        client: mockDidcommClient as Record<string, unknown>,
        isReady: true,
        error: null,
      });

      mockListMyContent.mockResolvedValueOnce({
        items: [],
        total: 0,
        limit: 50,
        offset: 0,
      });

      renderWithProviders(<MyContentPage />);

      await waitFor(() => {
        expect(screen.getByText('No content uploaded yet')).toBeInTheDocument();
        expect(screen.getByText(/Upload your first file/)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Upload Content/i })).toBeInTheDocument();
      });

      expect(mockListMyContent).toHaveBeenCalledWith(50, 0);
    });

    it('should display content list when user has uploaded content', async () => {
      vi.mocked(useDIDCommHook.useDIDComm).mockReturnValue({
        client: mockDidcommClient as Record<string, unknown>,
        isReady: true,
        error: null,
      });

      const mockContent = {
        items: [
          {
            contentHash: 'abc123def4567890123456789012345678901234567890123456789012345678',
            contentHashMnemonic: 'word1 word2 word3 word4 word5 word6 word7 word8 word9 word10 word11 word12 word13 word14 word15 word16 word17 word18 word19 word20 word21 word22 word23 word24',
            registeredAt: '2024-01-01T00:00:00Z',
            storageUri: 's3://bucket/key1',
            c2paPresent: true,
            dlrId: 'did:cheqd:testnet:dlr1',
          },
          {
            contentHash: 'def456abc1237890123456789012345678901234567890123456789012345678',
            contentHashMnemonic: 'another word1 word2 word3 word4 word5 word6 word7 word8 word9 word10 word11 word12 word13 word14 word15 word16 word17 word18 word19 word20 word21 word22 word23 word24',
            registeredAt: '2024-01-02T00:00:00Z',
            storageUri: 's3://bucket/key2',
            c2paPresent: false,
          },
        ],
        total: 2,
        limit: 50,
        offset: 0,
      };

      mockListMyContent.mockResolvedValueOnce(mockContent);

      renderWithProviders(<MyContentPage />);

      await waitFor(() => {
        expect(screen.getByText('My Content')).toBeInTheDocument();
        expect(screen.getByText(/abc123def4567890/)).toBeInTheDocument();
        expect(screen.getByText(/def456abc1237890/)).toBeInTheDocument();
        expect(screen.getByText('Signed')).toBeInTheDocument(); // First item has c2paPresent: true
      });

      // Check that mnemonic phrases are displayed (truncated)
      const mnemonicTexts = screen.getAllByText(/word1 word2 word3/);
      expect(mnemonicTexts.length).toBeGreaterThan(0);

      expect(mockListMyContent).toHaveBeenCalledWith(50, 0);
    });

    it('should display error message when DIDComm call fails', async () => {
      vi.mocked(useDIDCommHook.useDIDComm).mockReturnValue({
        client: mockDidcommClient as Record<string, unknown>,
        isReady: true,
        error: null,
      });

      mockListMyContent.mockRejectedValueOnce(new Error('DIDComm list content failed'));

      renderWithProviders(<MyContentPage />);

      await waitFor(() => {
        expect(screen.getByText(/DIDComm list content failed/i)).toBeInTheDocument();
      });
    });

    it('should navigate to verification page when View Details is clicked', async () => {
      vi.mocked(useDIDCommHook.useDIDComm).mockReturnValue({
        client: mockDidcommClient as Record<string, unknown>,
        isReady: true,
        error: null,
      });

      const mockContent = {
        items: [
          {
            contentHash: 'abc123def4567890123456789012345678901234567890123456789012345678',
            contentHashMnemonic: 'word1 word2 word3 word4 word5 word6 word7 word8 word9 word10 word11 word12 word13 word14 word15 word16 word17 word18 word19 word20 word21 word22 word23 word24',
            registeredAt: '2024-01-01T00:00:00Z',
            storageUri: 's3://bucket/key1',
            c2paPresent: true,
          },
        ],
        total: 1,
        limit: 50,
        offset: 0,
      };

      mockListMyContent.mockResolvedValueOnce(mockContent);

      renderWithProviders(<MyContentPage />);

      await waitFor(() => {
        const viewDetailsButton = screen.getByRole('button', { name: /View Details/i });
        viewDetailsButton.click();
        expect(mockNavigate).toHaveBeenCalledWith('/verify/abc123def4567890123456789012345678901234567890123456789012345678');
      });
    });

    it('should navigate to upload page when Upload Content button is clicked in empty state', async () => {
      vi.mocked(useDIDCommHook.useDIDComm).mockReturnValue({
        client: mockDidcommClient as Record<string, unknown>,
        isReady: true,
        error: null,
      });

      mockListMyContent.mockResolvedValueOnce({
        items: [],
        total: 0,
        limit: 50,
        offset: 0,
      });

      renderWithProviders(<MyContentPage />);

      await waitFor(() => {
        const uploadButton = screen.getByRole('button', { name: /Upload Content/i });
        uploadButton.click();
        expect(mockNavigate).toHaveBeenCalledWith('/');
      });
    });

    it('should format dates correctly', async () => {
      vi.mocked(useDIDCommHook.useDIDComm).mockReturnValue({
        client: mockDidcommClient as Record<string, unknown>,
        isReady: true,
        error: null,
      });

      const mockContent = {
        items: [
          {
            contentHash: 'abc123',
            registeredAt: '2024-01-15T10:30:00Z',
            storageUri: 's3://bucket/key1',
            c2paPresent: false,
          },
        ],
        total: 1,
        limit: 50,
        offset: 0,
      };

      mockListMyContent.mockResolvedValueOnce(mockContent);

      renderWithProviders(<MyContentPage />);

      await waitFor(() => {
        // Check that date is displayed (format depends on locale)
        const dateText = screen.getByText(/Jan|January|15|2024/);
        expect(dateText).toBeInTheDocument();
      });
    });
  });
});

