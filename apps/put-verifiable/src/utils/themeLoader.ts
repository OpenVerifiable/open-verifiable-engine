import React from 'react';
import { Theme, createTheme } from '@mui/material';

export interface ComponentRegistryTheme {
  id: string;
  name: string;
  description: string;
  version: string;
  author: string;
  tags: string[];
  components: {
    webPage: any;
    aboutPage: any;
    collectionPage: any;
  };
  globalStyles: {
    schemaOrg: any;
    materialUI: any;
    responsive: any;
  };
}

// Theme configuration interface for the main theme system
export interface ThemeConfig {
  id: string;
  name: string;
  description: string;
  version: string;
  author: string;
  tags: string[];
  preview: {
    primaryColor: string;
    secondaryColor: string;
    backgroundImage?: string;
  };
  navigation?: any;
  materialUI?: any;
  overrides?: any;
}

// Default themes for the theme system (empty - themes are loaded from DLR)
export const DEFAULT_THEMES: ThemeConfig[] = [];

// Theme loader class for the main theme system
export class ThemeLoader {
  private resourceResolver: any;

  constructor(resourceResolver: any) {
    this.resourceResolver = resourceResolver;
  }

  async loadThemeFromDLR(themeUri: string): Promise<ThemeConfig> {
    try {
      const resolved = await this.resourceResolver.resolve(themeUri);
      const themeData = resolved.data;
      
      // Extract theme configuration from the credential
      if (themeData.credentialSubject?.theme) {
        return {
          id: themeData.credentialSubject.theme.id,
          name: themeData.credentialSubject.theme.name,
          description: themeData.credentialSubject.theme.description,
          version: themeData.credentialSubject.theme.version,
          author: themeData.credentialSubject.theme.author,
          tags: themeData.credentialSubject.theme.tags,
          preview: themeData.credentialSubject.theme.preview,
          navigation: themeData.credentialSubject.theme.navigation,
          materialUI: themeData.credentialSubject.theme.materialUI,
          overrides: themeData.credentialSubject.theme.overrides
        };
      }
      
      throw new Error('Invalid theme data structure');
    } catch (error) {
      console.error('Failed to load theme from DLR:', error);
      throw error;
    }
  }

  getThemePreview(themeConfig: ThemeConfig): React.CSSProperties {
    // Generate a preview style object for the theme
    return {
      background: `linear-gradient(135deg, ${themeConfig.preview.primaryColor}20, ${themeConfig.preview.secondaryColor}20)`,
      border: `2px solid ${themeConfig.preview.primaryColor}`,
      borderRadius: '8px',
      padding: '12px',
      position: 'relative' as const,
      overflow: 'hidden' as const,
    };
  }

  applyTheme(themeConfig: ThemeConfig, mode: 'light' | 'dark'): Theme {
    // Get the appropriate palette based on mode
    const paletteKey = mode === 'light' ? 'paletteLight' : 'paletteDark';
    const themePalette = themeConfig.materialUI?.[paletteKey] || themeConfig.materialUI?.palette;
    
    // Create a proper Material-UI theme from the configuration
    return createTheme({
      palette: {
        mode,
        primary: {
          main: themePalette?.primary?.main || themeConfig.preview.primaryColor,
          light: themePalette?.primary?.light || themeConfig.preview.primaryColor,
          dark: themePalette?.primary?.dark || themeConfig.preview.primaryColor,
          contrastText: themePalette?.primary?.contrastText || '#ffffff',
        },
        secondary: {
          main: themePalette?.secondary?.main || themeConfig.preview.secondaryColor,
          light: themePalette?.secondary?.light || themeConfig.preview.secondaryColor,
          dark: themePalette?.secondary?.dark || themeConfig.preview.secondaryColor,
          contrastText: themePalette?.secondary?.contrastText || '#ffffff',
        },
        background: {
          default: themePalette?.background?.default || (mode === 'light' ? '#f5f5f5' : '#121212'),
          paper: themePalette?.background?.paper || (mode === 'light' ? '#ffffff' : '#1e1e1e'),
        },
        text: {
          primary: themePalette?.text?.primary || (mode === 'light' ? '#000000' : '#ffffff'),
          secondary: themePalette?.text?.secondary || (mode === 'light' ? '#666666' : '#cccccc'),
          disabled: themePalette?.text?.disabled || (mode === 'light' ? '#999999' : '#666666'),
        },
        error: {
          main: themePalette?.error?.main || '#d32f2f',
          light: themePalette?.error?.light || '#ef5350',
          dark: themePalette?.error?.dark || '#c62828',
          contrastText: themePalette?.error?.contrastText || '#ffffff',
        },
        warning: {
          main: themePalette?.warning?.main || '#ed6c02',
          light: themePalette?.warning?.light || '#ff9800',
          dark: themePalette?.warning?.dark || '#e65100',
          contrastText: themePalette?.warning?.contrastText || '#ffffff',
        },
        success: {
          main: themePalette?.success?.main || '#2e7d32',
          light: themePalette?.success?.light || '#4caf50',
          dark: themePalette?.success?.dark || '#1b5e20',
          contrastText: themePalette?.success?.contrastText || '#ffffff',
        },
        info: {
          main: themePalette?.info?.main || '#0288d1',
          light: themePalette?.info?.light || '#03a9f4',
          dark: themePalette?.info?.dark || '#01579b',
          contrastText: themePalette?.info?.contrastText || '#ffffff',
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
              color: mode === 'light' ? (themePalette?.primary?.main || themeConfig.preview.primaryColor) : '#ffffff',
              borderBottom: `1px solid ${mode === 'light' ? '#e0e0e0' : '#333333'}`,
            },
          },
        },
      },
    });
  }
}

export interface ComponentRegistryThemeCredential {
  '@context': string[];
  type: string[];
  issuer: {
    id: string;
    name: string;
  };
  issuanceDate: string;
  credentialSubject: {
    id: string;
    type: string;
    componentRegistry: ComponentRegistryTheme;
  };
  proof: any;
}

/**
 * Loads component registry theme configuration from mock registry
 */
export async function loadComponentRegistryTheme(_themeId: string = 'material-ui-enhanced'): Promise<ComponentRegistryTheme | null> {
  try {
    // In a real implementation, this would fetch from the registry
    // For now, we'll return a default configuration
    const defaultTheme: ComponentRegistryTheme = {
      id: 'material-ui-enhanced',
      name: 'Material-UI Enhanced Component Registry Theme',
      description: 'Enhanced Material-UI styling for schema.org page components',
      version: '1.0.0',
      author: 'Component Registry Team',
      tags: ['material-ui', 'schema.org', 'components', 'responsive'],
      components: {
        webPage: {
          paper: { elevation: 1, sx: { p: 3, mb: 3 } },
          header: { sx: { mb: 3 } },
          title: { variant: 'h3', component: 'h1', sx: { fontWeight: 'bold', color: 'primary.main', borderBottom: 2, borderColor: 'primary.main', pb: 1 } },
          mainContent: { sx: { mb: 3, '& p': { mb: 2 }, '& h1, & h2, & h3, & h4, & h5, & h6': { color: 'primary.main', mb: 1, mt: 2 } } },
          textSection: { sx: { mb: 3 } },
          author: { container: { sx: { mt: 3, pt: 2 } }, card: { sx: { display: 'flex', alignItems: 'center', gap: 1, p: 2, bgcolor: 'grey.50', borderRadius: 1 } } }
        },
        aboutPage: {
          paper: { elevation: 2, sx: { p: 4, mb: 3 } },
          header: { sx: { mb: 4, textAlign: 'center' } },
          title: { variant: 'h2', component: 'h1', sx: { fontWeight: 'bold', color: 'primary.main', borderBottom: 3, borderColor: 'primary.main', pb: 2, mb: 3 } },
          aboutSection: { sx: { mb: 4 } },
          aboutTitle: { variant: 'h4', component: 'h2', sx: { color: 'primary.main', mb: 3, display: 'flex', alignItems: 'center', gap: 1 } },
          aboutChip: { label: 'About', color: 'primary', variant: 'outlined', size: 'small', sx: { mr: 1 } },
          contentCard: { variant: 'outlined', sx: { p: 3 } },
          author: { container: { sx: { mt: 4, pt: 3 } }, card: { variant: 'outlined', sx: { p: 2, bgcolor: 'grey.50', border: '1px solid', borderColor: 'primary.light' } }, chip: { label: 'Author', color: 'primary', variant: 'filled', size: 'small' } }
        },
        collectionPage: {
          paper: { elevation: 1, sx: { p: 3, mb: 3 } },
          header: { sx: { mb: 4, textAlign: 'center' } },
          title: { variant: 'h3', component: 'h1', sx: { fontWeight: 'bold', color: 'primary.main', borderBottom: 2, borderColor: 'primary.main', pb: 2, mb: 3 } },
          grid: { container: { spacing: 3 }, item: { xs: 12, sm: 6, md: 4 } },
          itemCard: { elevation: 2, sx: { height: '100%', display: 'flex', flexDirection: 'column', transition: 'transform 0.2s ease-in-out, box-shadow 0.2s ease-in-out', '&:hover': { transform: 'translateY(-4px)', boxShadow: 4 } } },
          itemContent: { sx: { flexGrow: 1, p: 3 } },
          footer: { container: { sx: { mt: 4, pt: 3 } }, card: { variant: 'outlined', sx: { p: 2, bgcolor: 'grey.50', textAlign: 'center' } }, chip: { label: 'Total Items', color: 'primary', variant: 'outlined', size: 'small' } }
        }
      },
      globalStyles: {
        schemaOrg: {
          itemscope: { position: 'relative' },
          itemscopeBefore: { content: "''", position: 'absolute', top: '-2px', left: '-2px', right: '-2px', bottom: '-2px', background: 'linear-gradient(45deg, transparent 49%, rgba(25, 118, 210, 0.1) 50%, transparent 51%)', borderRadius: 'inherit', pointerEvents: 'none', zIndex: -1 },
          metaItemprop: { display: 'none' }
        },
        materialUI: {
          paper: { transition: 'box-shadow 0.3s ease-in-out' },
          card: { transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)' },
          cardHover: { transform: 'translateY(-4px)', boxShadow: '0 8px 25px rgba(0, 0, 0, 0.15)' },
          typography: { lineHeight: 1.6 },
          chip: { fontWeight: 500, letterSpacing: '0.5px' }
        },
        responsive: {
          mobile: { maxWidth: '600px', gridContainer: { margin: '0 !important' }, gridItem: { padding: '8px !important' } }
        }
      }
    };
    
    return defaultTheme;
  } catch (error) {
    console.warn('Failed to load component registry theme:', error);
    return null;
  }
}

/**
 * Applies component registry theme styles to Material-UI theme
 */
export function applyComponentRegistryTheme(
  muiTheme: Theme, 
  componentTheme: ComponentRegistryTheme
): Theme {
  // Create enhanced theme with component registry styles
  const enhancedTheme = {
    ...muiTheme,
    componentRegistry: componentTheme
  };

  return enhancedTheme as Theme & { componentRegistry: ComponentRegistryTheme };
}

/**
 * Gets component-specific styling from theme configuration
 */
export function getComponentStyles(
  componentType: 'webPage' | 'aboutPage' | 'collectionPage',
  theme: Theme & { componentRegistry?: ComponentRegistryTheme }
): any {
  if (!theme.componentRegistry) {
    return {};
  }

  return theme.componentRegistry.components[componentType] || {};
}

/**
 * Gets global styles from theme configuration
 */
export function getGlobalStyles(
  theme: Theme & { componentRegistry?: ComponentRegistryTheme }
): any {
  if (!theme.componentRegistry) {
    return {};
  }

  return theme.componentRegistry.globalStyles || {};
}

/**
 * Applies responsive styles based on screen size
 */
export function getResponsiveStyles(
  theme: Theme & { componentRegistry?: ComponentRegistryTheme },
  breakpoint: 'mobile' | 'tablet' | 'desktop' = 'desktop'
): any {
  const globalStyles = getGlobalStyles(theme);
  
  if (breakpoint === 'mobile' && globalStyles.responsive?.mobile) {
    return globalStyles.responsive.mobile;
  }
  
  return {};
}