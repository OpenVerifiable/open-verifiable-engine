import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from '@mui/material/styles';
import { expect, test, describe, vi, beforeEach } from 'vitest';
import { AppRouter } from '../AppRouter';
import { theme } from '../../theme';

// Mock the snapshot loader
vi.mock('../../utils/snapshotLoader', () => ({
  loadSnapshot: vi.fn().mockResolvedValue({
    siteDid: 'did:cheqd:testnet:example-site',
    snapshotNumber: 1,
    routes: [
      {
        path: '/',
        contentRef: 'home-page',
        title: 'Home',
      },
      {
        path: '/about',
        contentRef: 'about-page',
        title: 'About',
      },
    ],
    resources: [],
    proof: {
      type: 'Ed25519Signature2020',
      verificationMethod: 'did:cheqd:testnet:example-site#key-1',
      created: new Date().toISOString(),
      proofPurpose: 'assertionMethod',
      proofValue: 'mock-proof-value',
    },
  }),
  resolveContent: vi.fn().mockImplementation((contentRef) => {
    const mockContent = {
      'home-page': {
        schema: {
          type: 'object',
          title: 'Home Page',
          properties: {
            title: { type: 'string' },
            content: { type: 'string' },
          },
        },
        uiSchema: {},
        data: {
          title: 'Welcome Home',
          content: 'This is the home page content.',
        },
      },
      'about-page': {
        schema: {
          type: 'object',
          title: 'About Page',
          properties: {
            title: { type: 'string' },
            description: { type: 'string' },
          },
        },
        uiSchema: {},
        data: {
          title: 'About Us',
          description: 'This is the about page content.',
        },
      },
    };
    return Promise.resolve(mockContent[contentRef as keyof typeof mockContent]);
  }),
}));

// Mock the verification provider
vi.mock('../../components/VerificationProvider', () => ({
  useVerification: () => ({
    verifyContent: vi.fn().mockResolvedValue(true),
  }),
}));

const TestWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <BrowserRouter>
    <ThemeProvider theme={theme}>
      {children}
    </ThemeProvider>
  </BrowserRouter>
);

describe('AppRouter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('shows loading state initially', () => {
    render(
      <TestWrapper>
        <AppRouter />
      </TestWrapper>
    );

    expect(screen.getByText('Loading verifiable content...')).toBeInTheDocument();
  });

  test('renders routes after loading snapshot', async () => {
    render(
      <TestWrapper>
        <AppRouter />
      </TestWrapper>
    );

    // Wait for loading to complete
    await waitFor(() => {
      expect(screen.queryByText('Loading verifiable content...')).not.toBeInTheDocument();
    });

    // Should render the home page content
    await waitFor(() => {
      expect(screen.getByText('Home Page')).toBeInTheDocument();
    });
  });

  test('shows error when snapshot loading fails', async () => {
    const { loadSnapshot } = await import('../../utils/snapshotLoader');
    vi.mocked(loadSnapshot).mockRejectedValueOnce(new Error('Failed to load snapshot'));

    render(
      <TestWrapper>
        <AppRouter />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Failed to load snapshot')).toBeInTheDocument();
    });
  });

  test('shows warning when no routes found', async () => {
    const { loadSnapshot } = await import('../../utils/snapshotLoader');
    vi.mocked(loadSnapshot).mockResolvedValueOnce({
      siteDid: 'did:cheqd:testnet:example-site',
      snapshotNumber: 1,
      routes: [],
      resources: [],
      proof: {
        type: 'Ed25519Signature2020',
        verificationMethod: 'did:cheqd:testnet:example-site#key-1',
        created: new Date().toISOString(),
        proofPurpose: 'assertionMethod',
        proofValue: 'mock-proof-value',
      },
    });

    render(
      <TestWrapper>
        <AppRouter />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText(/No routes found in snapshot/)).toBeInTheDocument();
    });
  });
});
