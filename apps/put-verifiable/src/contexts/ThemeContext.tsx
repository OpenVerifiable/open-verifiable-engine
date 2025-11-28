import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { ThemeProvider, createTheme } from '@mui/material';
import { ThemeLoader, ThemeConfig } from '../utils/themeLoader';

type ThemeMode = 'light' | 'dark';

interface ThemeContextType {
  mode: ThemeMode;
  currentTheme: ThemeConfig | null;
  availableThemes: ThemeConfig[];
  isLoading: boolean;
  toggleTheme: () => void;
  setTheme: (themeId: string) => void;
  loadThemeFromDLR: (themeUri: string) => Promise<void>;
  themeLoader: ThemeLoader;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

interface ThemeContextProviderProps {
  children: ReactNode;
  resourceResolver?: any; // ResourceResolver type from @open-verifiable/core
}

export const ThemeContextProvider: React.FC<ThemeContextProviderProps> = ({ 
  children, 
  resourceResolver 
}) => {
  const [mode, setMode] = useState<ThemeMode>(() => {
    // Check localStorage first, then system preference
    const savedMode = localStorage.getItem('theme-mode') as ThemeMode;
    if (savedMode) {
      return savedMode;
    }
    
    // Check system preference
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    
    return 'light';
  });

  const [currentTheme, setCurrentTheme] = useState<ThemeConfig | null>(null);
  const [availableThemes, setAvailableThemes] = useState<ThemeConfig[]>([]);
  const [isLoading, setIsLoading] = useState(true); // Start with true since we need to load themes
  
  console.log('ThemeContext render - isLoading:', isLoading, 'currentTheme:', currentTheme?.id);
  const [themeLoader] = useState(() => {
    // Create a mock resolver if none provided
    const mockResolver = resourceResolver || {
      resolve: async (uri: string) => {
        throw new Error(`No resource resolver provided for URI: ${uri}`);
      }
    };
    return new ThemeLoader(mockResolver);
  });

  const toggleTheme = () => {
    setMode(prevMode => {
      const newMode = prevMode === 'light' ? 'dark' : 'light';
      localStorage.setItem('theme-mode', newMode);
      return newMode;
    });
  };

  const setTheme = (themeId: string) => {
    const theme = availableThemes.find(t => t.id === themeId);
    if (theme) {
      console.log('Setting theme:', theme.id, 'with navigation:', theme.navigation);
      setCurrentTheme(theme);
      localStorage.setItem('current-theme-id', themeId);
    } else {
      console.warn('Theme not found:', themeId, 'Available themes:', availableThemes.map(t => t.id));
    }
  };

  const loadThemeFromDLR = async (themeUri: string) => {
    try {
      const theme = await themeLoader.loadThemeFromDLR(themeUri);
      console.log('Loaded theme data:', { id: theme.id, name: theme.name, navigation: theme.navigation });
      setAvailableThemes(prev => {
        const existing = prev.find(t => t.id === theme.id);
        if (existing) {
          return prev.map(t => t.id === theme.id ? theme : t);
        }
        return [...prev, theme];
      });
      
      // Set the first loaded theme as current if none is set
      if (!currentTheme) {
        console.log('Setting first loaded theme as current:', theme.id);
        setCurrentTheme(theme);
        setIsLoading(false);
      }
    } catch (error) {
      console.error('Failed to load theme from DLR:', error);
      throw error;
    }
  };

  // Load verifiable themes from DLR on mount (non-blocking)
  useEffect(() => {
    const loadVerifiableThemes = async () => {
      try {
        // Load the verifiable themes
        const themeUris = [
          'did:cheqd:testnet:theme-registry#corporate-blue',
          'did:cheqd:testnet:theme-registry#dark-modern',
          'did:cheqd:testnet:theme-registry#forest-green',
          'did:cheqd:testnet:theme-registry#ocean-deep',
          'did:cheqd:testnet:theme-registry#sunset-warm'
        ];

        let loadedCount = 0;
        for (const uri of themeUris) {
          try {
            console.log(`Loading theme: ${uri}`);
            await loadThemeFromDLR(uri);
            console.log(`Successfully loaded theme: ${uri}`);
            loadedCount++;
          } catch (error) {
            console.warn(`Failed to load theme: ${uri}`, error);
          }
        }
        
        // If no themes were loaded successfully, set loading to false
        if (loadedCount === 0) {
          console.warn('No themes were loaded successfully');
          setIsLoading(false);
        }
      } catch (error) {
        console.error('Failed to load verifiable themes:', error);
        setIsLoading(false);
      } finally {
        console.log('Theme loading completed');
      }
    };

    // Load themes in the background without blocking initial render
    loadVerifiableThemes();
  }, []);

  // Initialize current theme from localStorage when themes are loaded
  useEffect(() => {
    console.log('Available themes:', availableThemes.map(t => ({ id: t.id, name: t.name })));
    const savedThemeId = localStorage.getItem('current-theme-id');
    console.log('Saved theme ID:', savedThemeId);
    
    // Only set theme if we haven't set one yet and themes are loaded
    if (availableThemes.length > 0) {
      if (savedThemeId) {
        const theme = availableThemes.find(t => t.id === savedThemeId);
        if (theme && theme.id !== currentTheme?.id) {
          console.log('Setting current theme from localStorage:', theme.id);
          setCurrentTheme(theme);
        }
      }
    }
  }, [availableThemes, currentTheme]);

  // Listen for system theme changes
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      // Only update if user hasn't manually set a preference
      if (!localStorage.getItem('theme-mode')) {
        setMode(e.matches ? 'dark' : 'light');
      }
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  // Update body data-theme attribute for CSS selectors
  useEffect(() => {
    document.body.setAttribute('data-theme', mode);
    if (currentTheme) {
      document.body.setAttribute('data-theme-id', currentTheme.id);
    }
  }, [mode, currentTheme]);

  // Create Material-UI theme from current theme configuration
  const theme = React.useMemo(() => {
    if (currentTheme) {
      try {
        // Apply the theme using the theme loader
        return themeLoader.applyTheme(currentTheme, mode);
      } catch (error) {
        console.error('Failed to apply theme:', error);
        // Fall back to default theme if theme application fails
      }
    }
    
    // Fallback to default theme creation
    return createTheme({
      palette: {
        mode,
        primary: {
          main: '#1976d2',
          light: '#42a5f5',
          dark: '#1565c0',
        },
        secondary: {
          main: '#dc004e',
          light: '#ff5983',
          dark: '#9a0036',
        },
        background: {
          default: mode === 'light' ? '#f5f5f5' : '#121212',
          paper: mode === 'light' ? '#ffffff' : '#1e1e1e',
        },
        error: {
          main: '#d32f2f',
          light: '#ef5350',
          dark: '#c62828',
        },
        warning: {
          main: '#ed6c02',
          light: '#ff9800',
          dark: '#e65100',
        },
        success: {
          main: '#2e7d32',
          light: '#4caf50',
          dark: '#1b5e20',
        },
      },
      typography: {
        fontFamily: '"Roboto", "Helvetica", "Arial", sans-serif',
        h1: {
          fontSize: '2.5rem',
          fontWeight: 600,
        },
        h2: {
          fontSize: '2rem',
          fontWeight: 600,
        },
        h3: {
          fontSize: '1.75rem',
          fontWeight: 500,
        },
        h4: {
          fontSize: '1.5rem',
          fontWeight: 500,
        },
        h5: {
          fontSize: '1.25rem',
          fontWeight: 500,
        },
        h6: {
          fontSize: '1rem',
          fontWeight: 500,
        },
      },
      shape: {
        borderRadius: 8,
      },
      components: {
        MuiButton: {
          styleOverrides: {
            root: {
              textTransform: 'none',
              borderRadius: 8,
            },
          },
        },
        MuiCard: {
          styleOverrides: {
            root: {
              borderRadius: 12,
              boxShadow: mode === 'light' 
                ? '0 2px 8px rgba(0,0,0,0.1)' 
                : '0 2px 8px rgba(0,0,0,0.3)',
            },
          },
        },
        MuiPaper: {
          styleOverrides: {
            root: {
              borderRadius: 12,
            },
          },
        },
        MuiAppBar: {
          styleOverrides: {
            root: {
              backgroundColor: mode === 'light' ? '#ffffff' : '#1e1e1e',
              color: mode === 'light' ? '#1976d2' : '#ffffff',
              borderBottom: `1px solid ${mode === 'light' ? '#e0e0e0' : '#333333'}`,
            },
          },
        },
      },
    });
  }, [currentTheme, mode, themeLoader]);

  const value: ThemeContextType = {
    mode,
    currentTheme,
    availableThemes,
    isLoading,
    toggleTheme,
    setTheme,
    loadThemeFromDLR,
    themeLoader,
  };

  return (
    <ThemeContext.Provider value={value}>
      <ThemeProvider theme={theme}>
        {children}
      </ThemeProvider>
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextType => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeContextProvider');
  }
  return context;
};
