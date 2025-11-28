import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from '@mui/material/styles';
import { expect, test, describe, vi } from 'vitest';
import App from '../App';
import { theme } from '../theme';

// Mock all the components to focus on App integration
vi.mock('../components/Header', () => ({
  Header: () => <div data-testid="header">Header</div>,
}));

vi.mock('../components/Footer', () => ({
  Footer: () => <div data-testid="footer">Footer</div>,
}));

vi.mock('../components/ErrorBoundary', () => ({
  ErrorBoundary: ({ children }: { children: React.ReactNode }) => <div data-testid="error-boundary">{children}</div>,
}));

vi.mock('../components/OfflineBanner', () => ({
  OfflineBanner: () => <div data-testid="offline-banner">Offline Banner</div>,
}));

vi.mock('../components/VerificationBanner', () => ({
  VerificationBanner: () => <div data-testid="verification-banner">Verification Banner</div>,
}));

vi.mock('../router/AppRouter', () => ({
  AppRouter: () => <div data-testid="app-router">App Router</div>,
}));

vi.mock('../components/VerificationProvider', () => ({
  VerificationProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="verification-provider">{children}</div>
  ),
}));

const TestWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <BrowserRouter>
    <ThemeProvider theme={theme}>
      {children}
    </ThemeProvider>
  </BrowserRouter>
);

describe('App', () => {
  test('renders main app structure', () => {
    render(
      <TestWrapper>
        <App />
      </TestWrapper>
    );

    expect(screen.getByTestId('header')).toBeInTheDocument();
    expect(screen.getByTestId('footer')).toBeInTheDocument();
    expect(screen.getByTestId('error-boundary')).toBeInTheDocument();
    expect(screen.getByTestId('verification-provider')).toBeInTheDocument();
    expect(screen.getByTestId('offline-banner')).toBeInTheDocument();
    expect(screen.getByTestId('verification-banner')).toBeInTheDocument();
    expect(screen.getByTestId('app-router')).toBeInTheDocument();
  });

  test('has correct layout structure', () => {
    render(
      <TestWrapper>
        <App />
      </TestWrapper>
    );

    // Check that the main container has the correct structure
    const container = screen.getByRole('main');
    expect(container).toBeInTheDocument();
    
    // Check that the container includes the banners and router
    expect(container).toContainElement(screen.getByTestId('offline-banner'));
    expect(container).toContainElement(screen.getByTestId('verification-banner'));
    expect(container).toContainElement(screen.getByTestId('app-router'));
  });
});
