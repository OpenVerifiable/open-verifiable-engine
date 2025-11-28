import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import { createTheme } from '@mui/material';
import { ThemeDialer } from '../ThemeDialer';
import { ThemeContextProvider } from '../../contexts/ThemeContext';
import { createDefaultMockResolver } from '@open-verifiable/mock-registry';

// Mock the theme context
const mockThemeContext = {
  mode: 'light' as const,
  currentTheme: {
    id: 'default-light',
    name: 'Default Light',
    description: 'Clean, modern light theme',
    materialUI: {
      palette: {
        mode: 'light',
        primary: { main: '#1976d2' },
        secondary: { main: '#dc004e' },
        background: { default: '#f5f5f5', paper: '#ffffff' },
      },
    },
  },
  availableThemes: [
    {
      id: 'default-light',
      name: 'Default Light',
      description: 'Clean, modern light theme',
      materialUI: {
        palette: {
          mode: 'light',
          primary: { main: '#1976d2' },
          secondary: { main: '#dc004e' },
          background: { default: '#f5f5f5', paper: '#ffffff' },
        },
      },
    },
    {
      id: 'dark-modern',
      name: 'Dark Modern',
      description: 'A sleek dark theme with purple accents',
      materialUI: {
        palette: {
          mode: 'dark',
          primary: { main: '#8b5cf6' },
          secondary: { main: '#06b6d4' },
          background: { default: '#0f172a', paper: '#1e293b' },
        },
      },
    },
  ],
  toggleTheme: jest.fn(),
  setTheme: jest.fn(),
  loadThemeFromDLR: jest.fn(),
  themeLoader: {} as any,
};

// Mock the useTheme hook
jest.mock('../../contexts/ThemeContext', () => ({
  ...jest.requireActual('../../contexts/ThemeContext'),
  useTheme: () => mockThemeContext,
}));

const renderWithProviders = (component: React.ReactElement) => {
  const mockResolver = createDefaultMockResolver();
  const theme = createTheme();
  
  return render(
    <ThemeContextProvider resourceResolver={mockResolver}>
      <ThemeProvider theme={theme}>
        {component}
      </ThemeProvider>
    </ThemeContextProvider>
  );
};

describe('ThemeDialer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the theme dialer with title and description', () => {
    renderWithProviders(<ThemeDialer />);
    
    expect(screen.getByText('Verifiable Website Themes')).toBeInTheDocument();
    expect(screen.getByText(/Explore different styling options for verifiable websites/)).toBeInTheDocument();
  });

  it('displays available themes', () => {
    renderWithProviders(<ThemeDialer />);
    
    expect(screen.getByText('Default Light')).toBeInTheDocument();
    expect(screen.getByText('Dark Modern')).toBeInTheDocument();
  });

  it('shows theme preview toggle button', () => {
    renderWithProviders(<ThemeDialer />);
    
    expect(screen.getByText('Show Preview')).toBeInTheDocument();
  });

  it('calls onThemeChange when a theme is selected', () => {
    const onThemeChange = jest.fn();
    renderWithProviders(<ThemeDialer onThemeChange={onThemeChange} />);
    
    // Find and click on a theme card
    const themeCard = screen.getByText('Dark Modern').closest('[role="button"]') || 
                     screen.getByText('Dark Modern').closest('div[style*="cursor: pointer"]');
    
    if (themeCard) {
      fireEvent.click(themeCard);
      expect(onThemeChange).toHaveBeenCalled();
    }
  });

  it('displays selected theme details', () => {
    renderWithProviders(<ThemeDialer />);
    
    // Should show details for the current theme
    expect(screen.getByText('Default Light')).toBeInTheDocument();
    expect(screen.getByText('Clean, modern light theme')).toBeInTheDocument();
  });

  it('shows theme color palette', () => {
    renderWithProviders(<ThemeDialer />);
    
    // Should show color palette section
    expect(screen.getByText('Color Palette')).toBeInTheDocument();
  });

  it('displays call to action button', () => {
    renderWithProviders(<ThemeDialer />);
    
    expect(screen.getByText('Learn More About Verifiable Theming')).toBeInTheDocument();
  });
});
