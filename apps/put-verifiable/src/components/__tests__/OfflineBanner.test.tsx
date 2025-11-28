import React from 'react';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import { expect, test, describe, vi } from 'vitest';
import { OfflineBanner } from '../OfflineBanner';
import { VerificationProvider } from '../VerificationProvider';
import { theme } from '../../theme';

const TestWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ThemeProvider theme={theme}>
    <VerificationProvider>
      {children}
    </VerificationProvider>
  </ThemeProvider>
);

describe('OfflineBanner', () => {
  test('does not render when online', () => {
    render(
      <TestWrapper>
        <OfflineBanner />
      </TestWrapper>
    );

    expect(screen.queryByText(/You are currently offline/)).not.toBeInTheDocument();
  });

  test('renders when offline', () => {
    // Mock offline status
    Object.defineProperty(navigator, 'onLine', {
      writable: true,
      value: false,
    });

    render(
      <TestWrapper>
        <OfflineBanner />
      </TestWrapper>
    );

    expect(screen.getByText(/You are currently offline/)).toBeInTheDocument();
    expect(screen.getByText(/Content may be served from cache/)).toBeInTheDocument();
  });

  test('has correct alert severity', () => {
    // Mock offline status
    Object.defineProperty(navigator, 'onLine', {
      writable: true,
      value: false,
    });

    render(
      <TestWrapper>
        <OfflineBanner />
      </TestWrapper>
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveClass('MuiAlert-standardWarning');
  });
});
