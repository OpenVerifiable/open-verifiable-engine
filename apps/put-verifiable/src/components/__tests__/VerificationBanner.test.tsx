import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import { expect, test, describe, vi } from 'vitest';
import { VerificationBanner } from '../VerificationBanner';
import { VerificationProvider } from '../VerificationProvider';
import { theme } from '../../theme';

const TestWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ThemeProvider theme={theme}>
    <VerificationProvider>
      {children}
    </VerificationProvider>
  </ThemeProvider>
);

describe('VerificationBanner', () => {
  test('does not render when verification is verified', async () => {
    render(
      <TestWrapper>
        <VerificationBanner />
      </TestWrapper>
    );

    // Wait for initial verification to complete
    await waitFor(() => {
      expect(screen.queryByText(/Verifying content integrity/)).not.toBeInTheDocument();
    });
  });

  test('renders pending verification message', () => {
    render(
      <TestWrapper>
        <VerificationBanner />
      </TestWrapper>
    );

    // Should show pending message initially
    expect(screen.getByText(/Verifying content integrity/)).toBeInTheDocument();
  });

  test('renders error message when verification fails', async () => {
    // Mock Math.random to cause verification failure
    const originalRandom = Math.random;
    Math.random = vi.fn(() => 0.05); // 5% success rate (will fail)

    render(
      <TestWrapper>
        <VerificationBanner />
      </TestWrapper>
    );

    // Wait for verification to fail
    await waitFor(() => {
      expect(screen.getByText(/Content verification failed/)).toBeInTheDocument();
    });

    // Restore Math.random
    Math.random = originalRandom;
  });

  test('does not render when offline', () => {
    // Mock offline status
    Object.defineProperty(navigator, 'onLine', {
      writable: true,
      value: false,
    });

    render(
      <TestWrapper>
        <VerificationBanner />
      </TestWrapper>
    );

    expect(screen.queryByText(/Verifying content integrity/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Content verification failed/)).not.toBeInTheDocument();
  });
});
