import React from 'react';
import { render } from '@testing-library/react';
import { expect, test, vi, describe } from 'vitest';

// Mock ReactDOM
const mockCreateRoot = vi.fn(() => ({
  render: vi.fn(),
}));

vi.mock('react-dom/client', () => ({
  createRoot: mockCreateRoot,
}));

// Mock all the providers and components
vi.mock('react-router-dom', () => ({
  BrowserRouter: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="browser-router">{children}</div>
  ),
}));

vi.mock('@mui/material/styles', () => ({
  ThemeProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="theme-provider">{children}</div>
  ),
}));

vi.mock('@mui/material/CssBaseline', () => ({
  default: () => <div data-testid="css-baseline" />,
}));

vi.mock('react-helmet-async', () => ({
  HelmetProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="helmet-provider">{children}</div>
  ),
}));

vi.mock('./App', () => ({
  default: () => <div data-testid="app">App Component</div>,
}));

vi.mock('./components/VerificationProvider', () => ({
  VerificationProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="verification-provider">{children}</div>
  ),
}));

vi.mock('./theme', () => ({
  theme: { mock: 'theme' },
}));

describe('main.tsx', () => {
  test('creates root and renders app', async () => {
    // Import main after mocks are set up
    await import('../main');

    expect(mockCreateRoot).toHaveBeenCalledWith(
      expect.any(HTMLElement) // document.getElementById('root')
    );

    const mockRoot = mockCreateRoot.mock.results[0].value;
    expect(mockRoot.render).toHaveBeenCalled();
  });
});
