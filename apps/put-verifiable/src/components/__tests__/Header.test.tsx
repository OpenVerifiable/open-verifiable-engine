import React from 'react';
import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { expect, test, vi, describe } from 'vitest';
import { Header } from '../Header';
import { VerificationProvider } from '../VerificationProvider';
import { ThemeContextProvider } from '../../contexts/ThemeContext';

const TestWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <BrowserRouter>
    <ThemeContextProvider>
      <VerificationProvider>
        {children}
      </VerificationProvider>
    </ThemeContextProvider>
  </BrowserRouter>
);

describe('Header', () => {
  test('renders header with logo and navigation', () => {
    render(
      <TestWrapper>
        <Header />
      </TestWrapper>
    );

    expect(screen.getByAltText('OpenVerifiable')).toBeInTheDocument();
    expect(screen.getByRole('banner')).toBeInTheDocument();
  });

  test('shows navigation items', () => {
    render(
      <TestWrapper>
        <Header />
      </TestWrapper>
    );

    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.getByText('About')).toBeInTheDocument();
    expect(screen.getByText('Schema Registry')).toBeInTheDocument();
  });

  test('shows verification status icons', () => {
    render(
      <TestWrapper>
        <Header />
      </TestWrapper>
    );

    // Should show verification status icons
    const icons = screen.getAllByRole('button');
    expect(icons.length).toBeGreaterThan(0);
  });

  test('shows theme toggle button', () => {
    render(
      <TestWrapper>
        <Header />
      </TestWrapper>
    );

    // Should show theme toggle button (dark mode icon by default in light mode)
    const themeToggle = screen.getByLabelText(/switch to dark mode/i);
    expect(themeToggle).toBeInTheDocument();
  });

  test('shows mobile menu button on small screens', () => {
    // Mock small screen
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 600,
    });

    render(
      <TestWrapper>
        <Header />
      </TestWrapper>
    );

    // Should show menu button for mobile
    const menuButton = screen.getByLabelText(/open drawer/i);
    expect(menuButton).toBeInTheDocument();
  });
});
