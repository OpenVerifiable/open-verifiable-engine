import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { Navigation } from '../Navigation';
import * as logtoReact from '@logto/react';

// Mock @logto/react
vi.mock('@logto/react', () => ({
  useLogto: vi.fn(),
}));

// Wrap component with providers
const renderWithProviders = (component: React.ReactElement, initialEntries = ['/']) => {
  const theme = createTheme();
  return render(
    <ThemeProvider theme={theme}>
      <MemoryRouter initialEntries={initialEntries}>
        {component}
      </MemoryRouter>
    </ThemeProvider>
  );
};

describe('Navigation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('navigation links', () => {
    it('should display Upload and Verify links', () => {
      vi.mocked(logtoReact.useLogto).mockReturnValue({
        isAuthenticated: false,
        signIn: vi.fn(),
        getAccessToken: vi.fn(),
        signOut: vi.fn(),
        getIdTokenClaims: vi.fn(),
        isLoading: false,
        error: undefined,
      } as Partial<typeof useLogto>);

      renderWithProviders(<Navigation />);

      expect(screen.getByRole('link', { name: /Upload/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Verify/i })).toBeInTheDocument();
    });

    it('should highlight Upload link when on upload page', () => {
      vi.mocked(logtoReact.useLogto).mockReturnValue({
        isAuthenticated: false,
        signIn: vi.fn(),
        getAccessToken: vi.fn(),
        signOut: vi.fn(),
        getIdTokenClaims: vi.fn(),
        isLoading: false,
        error: undefined,
      } as Partial<typeof useLogto>);

      renderWithProviders(<Navigation />, ['/']);

      const uploadLink = screen.getByRole('link', { name: /Upload/i });
      expect(uploadLink).toHaveAttribute('href', '/');
      // Check that it has the active variant (contained)
      expect(uploadLink.closest('button')).toHaveClass('MuiButton-contained');
    });

    it('should highlight Verify link when on verify page', () => {
      vi.mocked(logtoReact.useLogto).mockReturnValue({
        isAuthenticated: false,
        signIn: vi.fn(),
        getAccessToken: vi.fn(),
        signOut: vi.fn(),
        getIdTokenClaims: vi.fn(),
        isLoading: false,
        error: undefined,
      } as Partial<typeof useLogto>);

      renderWithProviders(<Navigation />, ['/verify']);

      const verifyLink = screen.getByRole('link', { name: /Verify/i });
      expect(verifyLink).toHaveAttribute('href', '/verify');
      expect(verifyLink.closest('button')).toHaveClass('MuiButton-contained');
    });
  });

  describe('My Content link', () => {
    it('should not display My Content link when not authenticated', () => {
      vi.mocked(logtoReact.useLogto).mockReturnValue({
        isAuthenticated: false,
        signIn: vi.fn(),
        getAccessToken: vi.fn(),
        signOut: vi.fn(),
        getIdTokenClaims: vi.fn(),
        isLoading: false,
        error: undefined,
      } as Partial<typeof useLogto>);

      renderWithProviders(<Navigation />);

      expect(screen.queryByRole('link', { name: /My Content/i })).not.toBeInTheDocument();
    });

    it('should display My Content link when authenticated', () => {
      vi.mocked(logtoReact.useLogto).mockReturnValue({
        isAuthenticated: true,
        signIn: vi.fn(),
        getAccessToken: vi.fn(),
        signOut: vi.fn(),
        getIdTokenClaims: vi.fn(),
        isLoading: false,
        error: undefined,
      } as Partial<typeof useLogto>);

      renderWithProviders(<Navigation />);

      const myContentLink = screen.getByRole('link', { name: /My Content/i });
      expect(myContentLink).toBeInTheDocument();
      expect(myContentLink).toHaveAttribute('href', '/my-content');
    });

    it('should highlight My Content link when on my-content page', () => {
      vi.mocked(logtoReact.useLogto).mockReturnValue({
        isAuthenticated: true,
        signIn: vi.fn(),
        getAccessToken: vi.fn(),
        signOut: vi.fn(),
        getIdTokenClaims: vi.fn(),
        isLoading: false,
        error: undefined,
      } as Partial<typeof useLogto>);

      renderWithProviders(<Navigation />, ['/my-content']);

      const myContentLink = screen.getByRole('link', { name: /My Content/i });
      expect(myContentLink).toHaveAttribute('href', '/my-content');
      expect(myContentLink.closest('button')).toHaveClass('MuiButton-contained');
    });

    it('should not highlight My Content link when on other pages', () => {
      vi.mocked(logtoReact.useLogto).mockReturnValue({
        isAuthenticated: true,
        signIn: vi.fn(),
        getAccessToken: vi.fn(),
        signOut: vi.fn(),
        getIdTokenClaims: vi.fn(),
        isLoading: false,
        error: undefined,
      } as Partial<typeof useLogto>);

      renderWithProviders(<Navigation />, ['/']);

      const myContentLink = screen.getByRole('link', { name: /My Content/i });
      expect(myContentLink.closest('button')).not.toHaveClass('MuiButton-contained');
    });
  });
});



