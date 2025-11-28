/**
 * Tests to ensure Vite bundling works correctly
 * These tests catch issues like _interopRequireDefault2 errors
 */

import { describe, it, expect, vi } from 'vitest';

describe('Vite Bundling Tests', () => {
  /**
   * Test that MUI Material can be imported without bundling errors
   * This catches the _interopRequireDefault2 is not a function error
   */
  it('should import MUI Material without errors', async () => {
    // Dynamic import to catch runtime errors
    const muiMaterial = await import('@mui/material');
    expect(muiMaterial).toBeDefined();
    expect(muiMaterial.createTheme).toBeDefined();
    expect(typeof muiMaterial.createTheme).toBe('function');
  });

  /**
   * Test that MUI System can be imported without errors
   * This is where the error was occurring
   */
  it('should import MUI System without errors', async () => {
    const muiSystem = await import('@mui/system');
    expect(muiSystem).toBeDefined();
  });

  /**
   * Test that Emotion packages work correctly
   */
  it('should import Emotion packages without errors', async () => {
    const emotionReact = await import('@emotion/react');
    const emotionStyled = await import('@emotion/styled');
    
    expect(emotionReact).toBeDefined();
    expect(emotionStyled).toBeDefined();
  });

  /**
   * Test that workspace packages can be imported
   */
  it('should import workspace packages without errors', async () => {
    const mockRegistry = await import('@open-verifiable/mock-registry');
    expect(mockRegistry).toBeDefined();
    expect(mockRegistry.createDefaultMockResolver).toBeDefined();
    expect(typeof mockRegistry.createDefaultMockResolver).toBe('function');
  });

  /**
   * Test that a theme can be created (integration test)
   */
  it('should create a MUI theme without errors', async () => {
    const { createTheme } = await import('@mui/material/styles');
    const theme = createTheme({
      palette: {
        primary: {
          main: '#1976d2',
        },
      },
    });
    
    expect(theme).toBeDefined();
    expect(theme.palette.primary.main).toBe('#1976d2');
  });

  /**
   * Test that MUI components can be imported
   */
  it('should import MUI components without errors', async () => {
    const { Button, Box, Typography } = await import('@mui/material');
    
    expect(Button).toBeDefined();
    expect(Box).toBeDefined();
    expect(Typography).toBeDefined();
  });

  /**
   * Test that React and ReactDOM work correctly
   */
  it('should import React without errors', async () => {
    const React = await import('react');
    const ReactDOM = await import('react-dom');
    
    expect(React).toBeDefined();
    expect(ReactDOM).toBeDefined();
    expect(React.createElement).toBeDefined();
  });
});

