import React from 'react';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import { expect, test, describe, vi } from 'vitest';
import { Footer } from '../Footer';
import { theme } from '../../theme';
import { PageDataProvider } from '../../contexts/PageDataContext';

// Mock the PageDataContext
const mockPageData = {
  pageData: {
    contentRef: 'home-page',
    data: {
      data: {
        name: 'Test Page',
        description: 'Test page description',
        author: {
          name: 'Test Organization'
        },
        mainEntity: {
          content: {
            sections: [
              {
                kind: 'hero',
                data: {
                  buttons: [
                    { label: 'View on GitHub', href: 'https://github.com/test-org', external: true }
                  ]
                }
              }
            ]
          }
        }
      }
    },
    loading: false,
    error: null
  },
  refreshPageData: vi.fn()
};

const TestWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ThemeProvider theme={theme}>
    <PageDataProvider routes={[]}>
      {children}
    </PageDataProvider>
  </ThemeProvider>
);

describe('Footer', () => {
  test('renders footer with default copyright and links when no page data', () => {
    render(
      <TestWrapper>
        <Footer />
      </TestWrapper>
    );

    expect(screen.getByText(/© 2024 Open Verifiable/)).toBeInTheDocument();
    expect(screen.getByText('GitHub')).toBeInTheDocument();
    expect(screen.getByText('Documentation')).toBeInTheDocument();
  });

  test('has correct footer structure', () => {
    render(
      <TestWrapper>
        <Footer />
      </TestWrapper>
    );

    const footer = screen.getByRole('contentinfo');
    expect(footer).toBeInTheDocument();
    expect(footer.tagName).toBe('FOOTER');
  });

  test('links have correct attributes', () => {
    render(
      <TestWrapper>
        <Footer />
      </TestWrapper>
    );

    const githubLink = screen.getByText('GitHub');
    const docsLink = screen.getByText('Documentation');

    expect(githubLink.closest('a')).toHaveAttribute('href', 'https://github.com/open-verifiable');
    expect(githubLink.closest('a')).toHaveAttribute('target', '_blank');
    expect(githubLink.closest('a')).toHaveAttribute('rel', 'noopener noreferrer');

    expect(docsLink.closest('a')).toHaveAttribute('href', 'https://docs.open-verifiable.org');
    expect(docsLink.closest('a')).toHaveAttribute('target', '_blank');
    expect(docsLink.closest('a')).toHaveAttribute('rel', 'noopener noreferrer');
  });
});
