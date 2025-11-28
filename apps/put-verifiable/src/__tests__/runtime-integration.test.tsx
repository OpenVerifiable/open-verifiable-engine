/**
 * Runtime integration tests
 * These tests run in a browser-like environment to catch runtime errors
 */

import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import React from 'react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';

describe('Runtime Integration Tests', () => {
  /**
   * Test that the app can render with MUI theme provider
   * This catches runtime bundling errors
   */
  it('should render with MUI ThemeProvider without errors', () => {
    const theme = createTheme();
    
    const TestComponent = () => (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <div>Test</div>
      </ThemeProvider>
    );

    expect(() => {
      render(<TestComponent />);
    }).not.toThrow();
  });

  /**
   * Test that MUI components render correctly
   */
  it('should render MUI Button without errors', async () => {
    const { Button } = await import('@mui/material');
    
    const TestComponent = () => (
      <Button variant="contained">Test Button</Button>
    );

    expect(() => {
      render(<TestComponent />);
    }).not.toThrow();
  });

  /**
   * Test that workspace package components work
   */
  it('should use mock registry resolver without errors', async () => {
    const { createDefaultMockResolver } = await import('@open-verifiable/mock-registry');
    
    expect(() => {
      const resolver = createDefaultMockResolver();
      expect(resolver).toBeDefined();
      expect(resolver.metadata).toBeDefined();
    }).not.toThrow();
  });
});

