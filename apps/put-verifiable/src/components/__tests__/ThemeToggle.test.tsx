import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { expect, test, describe, vi } from 'vitest';
import { ThemeToggle } from '../ThemeToggle';
import { ThemeContextProvider } from '../../contexts/ThemeContext';

const TestWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ThemeContextProvider>
    {children}
  </ThemeContextProvider>
);

describe('ThemeToggle', () => {
  test('renders theme toggle button', () => {
    render(
      <TestWrapper>
        <ThemeToggle />
      </TestWrapper>
    );

    const toggleButton = screen.getByRole('button');
    expect(toggleButton).toBeInTheDocument();
  });

  test('shows dark mode icon in light mode', () => {
    render(
      <TestWrapper>
        <ThemeToggle />
      </TestWrapper>
    );

    // In light mode, should show dark mode icon
    const darkModeIcon = screen.getByTestId('DarkModeIcon');
    expect(darkModeIcon).toBeInTheDocument();
  });

  test('toggles theme when clicked', () => {
    render(
      <TestWrapper>
        <ThemeToggle />
      </TestWrapper>
    );

    const toggleButton = screen.getByRole('button');
    
    // Initially should show dark mode icon (light mode)
    expect(screen.getByTestId('DarkModeIcon')).toBeInTheDocument();
    
    // Click to toggle to dark mode
    fireEvent.click(toggleButton);
    
    // Should now show light mode icon (dark mode)
    expect(screen.getByTestId('LightModeIcon')).toBeInTheDocument();
  });

  test('has correct tooltip text', () => {
    render(
      <TestWrapper>
        <ThemeToggle />
      </TestWrapper>
    );

    // Should show tooltip for switching to dark mode (when in light mode)
    expect(screen.getByText(/switch to dark mode/i)).toBeInTheDocument();
  });

  test('persists theme preference in localStorage', () => {
    // Clear localStorage before test
    localStorage.clear();

    render(
      <TestWrapper>
        <ThemeToggle />
      </TestWrapper>
    );

    const toggleButton = screen.getByRole('button');
    fireEvent.click(toggleButton);

    // Should save theme preference to localStorage
    expect(localStorage.getItem('theme-mode')).toBe('dark');
  });
});
