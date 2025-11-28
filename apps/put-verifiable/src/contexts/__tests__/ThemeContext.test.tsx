import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { expect, test, describe, vi, beforeEach } from 'vitest';
import { ThemeContextProvider, useTheme } from '../ThemeContext';

// Test component to access theme context
const TestComponent: React.FC = () => {
  const { mode, toggleTheme } = useTheme();

  return (
    <div>
      <div data-testid="current-mode">{mode}</div>
      <button data-testid="toggle-theme" onClick={toggleTheme}>
        Toggle Theme
      </button>
    </div>
  );
};

const TestWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ThemeContextProvider>
    {children}
  </ThemeContextProvider>
);

describe('ThemeContext', () => {
  beforeEach(() => {
    // Clear localStorage before each test
    localStorage.clear();
    
    // Reset window.matchMedia mock
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation(query => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  test('provides initial light mode theme', () => {
    render(
      <TestWrapper>
        <TestComponent />
      </TestWrapper>
    );

    expect(screen.getByTestId('current-mode')).toHaveTextContent('light');
  });

  test('toggles between light and dark mode', () => {
    render(
      <TestWrapper>
        <TestComponent />
      </TestWrapper>
    );

    const toggleButton = screen.getByTestId('toggle-theme');
    const modeDisplay = screen.getByTestId('current-mode');

    // Initially light mode
    expect(modeDisplay).toHaveTextContent('light');

    // Toggle to dark mode
    fireEvent.click(toggleButton);
    expect(modeDisplay).toHaveTextContent('dark');

    // Toggle back to light mode
    fireEvent.click(toggleButton);
    expect(modeDisplay).toHaveTextContent('light');
  });

  test('persists theme preference in localStorage', () => {
    render(
      <TestWrapper>
        <TestComponent />
      </TestWrapper>
    );

    const toggleButton = screen.getByTestId('toggle-theme');

    // Toggle to dark mode
    fireEvent.click(toggleButton);

    // Should save to localStorage
    expect(localStorage.getItem('theme-mode')).toBe('dark');
  });

  test('loads theme preference from localStorage', () => {
    // Set dark mode in localStorage
    localStorage.setItem('theme-mode', 'dark');

    render(
      <TestWrapper>
        <TestComponent />
      </TestWrapper>
    );

    // Should load dark mode from localStorage
    expect(screen.getByTestId('current-mode')).toHaveTextContent('dark');
  });

  test('throws error when used outside provider', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => {
      render(<TestComponent />);
    }).toThrow('useTheme must be used within a ThemeContextProvider');

    consoleSpy.mockRestore();
  });

  test('respects system preference when no localStorage preference', () => {
    // Mock system preference for dark mode
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation(query => ({
        matches: query === '(prefers-color-scheme: dark)',
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    render(
      <TestWrapper>
        <TestComponent />
      </TestWrapper>
    );

    // Should use system preference (dark mode)
    expect(screen.getByTestId('current-mode')).toHaveTextContent('dark');
  });
});
