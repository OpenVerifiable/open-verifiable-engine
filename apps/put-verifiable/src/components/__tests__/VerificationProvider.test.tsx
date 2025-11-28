import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import { expect, test, vi, describe, beforeEach } from 'vitest';
import { VerificationProvider, useVerification } from '../VerificationProvider';
import { theme } from '../../theme';

// Mock navigator.onLine
Object.defineProperty(navigator, 'onLine', {
  writable: true,
  value: true,
});

const TestWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ThemeProvider theme={theme}>
    <VerificationProvider>
      {children}
    </VerificationProvider>
  </ThemeProvider>
);

const TestComponent: React.FC = () => {
  const { isOnline, verificationStatus, lastVerified, verifyContent } = useVerification();
  
  return (
    <div>
      <div data-testid="online-status">{isOnline ? 'online' : 'offline'}</div>
      <div data-testid="verification-status">{verificationStatus}</div>
      <div data-testid="last-verified">{lastVerified ? lastVerified.toISOString() : 'null'}</div>
      <button 
        data-testid="verify-button" 
        onClick={() => verifyContent({ test: 'data' })}
      >
        Verify Content
      </button>
    </div>
  );
};

describe('VerificationProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('provides initial verification state', () => {
    render(
      <TestWrapper>
        <TestComponent />
      </TestWrapper>
    );

    expect(screen.getByTestId('online-status')).toHaveTextContent('online');
    expect(screen.getByTestId('verification-status')).toHaveTextContent('pending');
    expect(screen.getByTestId('last-verified')).toHaveTextContent('null');
  });

  test('handles offline status', () => {
    // Mock offline status
    Object.defineProperty(navigator, 'onLine', {
      writable: true,
      value: false,
    });

    render(
      <TestWrapper>
        <TestComponent />
      </TestWrapper>
    );

    expect(screen.getByTestId('online-status')).toHaveTextContent('offline');
    expect(screen.getByTestId('verification-status')).toHaveTextContent('offline');
  });

  test('verifies content successfully', async () => {
    render(
      <TestWrapper>
        <TestComponent />
      </TestWrapper>
    );

    const verifyButton = screen.getByTestId('verify-button');
    verifyButton.click();

    // Wait for verification to complete
    await waitFor(() => {
      expect(screen.getByTestId('verification-status')).toHaveTextContent('verified');
    });

    // Check that lastVerified is set
    await waitFor(() => {
      const lastVerified = screen.getByTestId('last-verified');
      expect(lastVerified.textContent).not.toBe('null');
    });
  });

  test('handles verification failure', async () => {
    // Mock Math.random to return a value that will cause failure
    const originalRandom = Math.random;
    Math.random = vi.fn(() => 0.05); // 5% success rate (will fail)

    render(
      <TestWrapper>
        <TestComponent />
      </TestWrapper>
    );

    const verifyButton = screen.getByTestId('verify-button');
    verifyButton.click();

    // Wait for verification to complete
    await waitFor(() => {
      expect(screen.getByTestId('verification-status')).toHaveTextContent('error');
    });

    // Restore Math.random
    Math.random = originalRandom;
  });

  test('throws error when used outside provider', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    
    expect(() => {
      render(<TestComponent />);
    }).toThrow('useVerification must be used within a VerificationProvider');

    consoleSpy.mockRestore();
  });
});
