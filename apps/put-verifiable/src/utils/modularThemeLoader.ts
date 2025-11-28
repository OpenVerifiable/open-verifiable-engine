/**
 * Modular Theme Loader for DID-Linked Website Renderer
 * 
 * This loader extends the existing theme system to support modular configurations
 * loaded from separate DID-linked resources.
 */

import React from 'react';
import { 
  ConfigurationManager, 
  ModularThemeConfig, 
  ConfigurationReference 
} from '@open-verifiable-did-linked-website-renderer/core';
import { createTheme, Theme } from '@mui/material/styles';

export interface ModularThemeLoaderOptions {
  cache?: boolean;
  timeout?: number;
  retries?: number;
  verifySignature?: boolean;
  fallbackToEmbedded?: boolean;
}

export class ModularThemeLoader {
  private configManager: ConfigurationManager;
  private options: ModularThemeLoaderOptions;

  constructor(options: ModularThemeLoaderOptions = {}) {
    this.options = {
      cache: true,
      timeout: 10000,
      retries: 3,
      verifySignature: true,
      fallbackToEmbedded: true,
      ...options
    };
    
    this.configManager = new ConfigurationManager({
      cache: this.options.cache,
      timeout: this.options.timeout,
      retries: this.options.retries,
      verifySignature: this.options.verifySignature
    });
  }

  /**
   * Load a modular theme with all its configurations
   */
  async loadModularTheme(themeConfig: ModularThemeConfig): Promise<{
    theme: Theme;
    navigation?: any;
    layout?: any;
    error?: string;
  }> {
    try {
      // Extract configuration references
      const configReferences = Object.entries(themeConfig.configurations)
        .map(([type, reference]) => reference)
        .filter(Boolean) as ConfigurationReference[];

      // Load all configurations
      const configurations = await this.configManager.loadThemeConfigurations(
        themeConfig.configurations
      );

      // Check for required configurations
      const missingRequired = configReferences
        .filter(ref => ref.required && !configurations.has(ref.type))
        .map(ref => ref.type);

      if (missingRequired.length > 0) {
        throw new Error(`Missing required configurations: ${missingRequired.join(', ')}`);
      }

      // Create base theme
      const baseTheme = createTheme({
        palette: {
          mode: 'light',
        },
        typography: {
          fontFamily: 'Inter, system-ui, sans-serif',
        },
      });

      // Apply all configurations
      const result = this.configManager.applyConfigurations(configurations, baseTheme);

      // Apply theme overrides
      const finalTheme = this.applyThemeOverrides(result.theme, themeConfig.overrides);

      return {
        theme: finalTheme,
        navigation: result.navigation,
        layout: result.layout
      };

    } catch (error) {
      console.error('Failed to load modular theme:', error);
      
      if (this.options.fallbackToEmbedded) {
        console.warn('Falling back to embedded theme configuration');
        return this.loadEmbeddedTheme(themeConfig);
      }
      
      throw error;
    }
  }

  /**
   * Apply theme-specific overrides to the generated theme
   */
  private applyThemeOverrides(theme: Theme, overrides?: any): Theme {
    if (!overrides) return theme;

    let updatedTheme = { ...theme };

    // Apply navigation overrides
    if (overrides.navigation) {
      // Navigation overrides are handled by the Navigation component
      // This is just a placeholder for future theme-level navigation styling
    }

    // Apply header overrides
    if (overrides.header) {
      updatedTheme = {
        ...updatedTheme,
        components: {
          ...updatedTheme.components,
          MuiAppBar: {
            styleOverrides: {
              root: {
                ...(overrides.header.style === 'gradient' && {
                  background: 'linear-gradient(135deg, #ea580c 0%, #ec4899 100%)',
                }),
                ...(overrides.header.height === 'tall' && {
                  minHeight: '80px',
                }),
              }
            }
          }
        }
      };
    }

    // Apply footer overrides
    if (overrides.footer) {
      updatedTheme = {
        ...updatedTheme,
        components: {
          ...updatedTheme.components,
          MuiPaper: {
            styleOverrides: {
              root: {
                ...(overrides.footer.style === 'gradient' && {
                  '&.footer': {
                    background: 'linear-gradient(135deg, #ea580c 0%, #ec4899 100%)',
                  }
                })
              }
            }
          }
        }
      };
    }

    return updatedTheme;
  }

  /**
   * Fallback to embedded theme configuration
   */
  private async loadEmbeddedTheme(themeConfig: ModularThemeConfig): Promise<{
    theme: Theme;
    navigation?: any;
    layout?: any;
    error?: string;
  }> {
    // This would load the original embedded theme configuration
    // For now, return a basic theme
    const fallbackTheme = createTheme({
      palette: {
        mode: 'light',
        primary: {
          main: themeConfig.preview.primaryColor,
        },
        secondary: {
          main: themeConfig.preview.secondaryColor,
        },
      },
      typography: {
        fontFamily: 'Inter, system-ui, sans-serif',
      },
    });

    return {
      theme: fallbackTheme,
      error: 'Using fallback theme due to configuration loading failure'
    };
  }

  /**
   * Load a specific configuration type
   */
  async loadConfiguration(type: string, reference: ConfigurationReference): Promise<any> {
    return this.configManager.loadThemeConfigurations({ [type]: reference });
  }

  /**
   * Clear configuration cache
   */
  clearCache(): void {
    this.configManager.clearCache();
  }

  /**
   * Get cache statistics
   */
  getCacheStats() {
    return this.configManager.getCacheStats();
  }

  /**
   * Check if a theme is modular
   */
  static isModularTheme(themeConfig: any): themeConfig is ModularThemeConfig {
    return themeConfig.configurations && 
           typeof themeConfig.configurations === 'object' &&
           Object.keys(themeConfig.configurations).length > 0;
  }

  /**
   * Migrate embedded theme to modular format
   */
  static migrateToModular(embeddedTheme: any): ModularThemeConfig {
    // This would convert an embedded theme to modular format
    // For now, return a basic modular structure
    return {
      id: embeddedTheme.id || 'migrated-theme',
      name: embeddedTheme.name || 'Migrated Theme',
      description: embeddedTheme.description || 'Migrated from embedded theme',
      version: embeddedTheme.version || '1.0.0',
      author: embeddedTheme.author || 'Unknown',
      tags: embeddedTheme.tags || [],
      preview: embeddedTheme.preview || {
        primaryColor: '#ea580c',
        secondaryColor: '#ec4899'
      },
      configurations: {
        // This would be populated with references to extracted configurations
      }
    };
  }
}

/**
 * Hook for using modular themes in React components
 */
export function useModularTheme(themeConfig: ModularThemeConfig) {
  const [theme, setTheme] = React.useState<Theme | null>(null);
  const [navigation, setNavigation] = React.useState<any>(null);
  const [layout, setLayout] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const loader = new ModularThemeLoader();
    
    loader.loadModularTheme(themeConfig)
      .then(result => {
        setTheme(result.theme);
        setNavigation(result.navigation);
        setLayout(result.layout);
        setError(result.error || null);
      })
      .catch(err => {
        setError(err.message);
        console.error('Failed to load modular theme:', err);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [themeConfig]);

  return {
    theme,
    navigation,
    layout,
    loading,
    error
  };
}

// Re-export for convenience
export { ConfigurationManager } from '@open-verifiable-did-linked-website-renderer/core';
