/**
 * Modular Theme Demo Component
 * 
 * This component demonstrates how to use the modular configuration system
 * to load and apply themes with separate configuration components.
 */

import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Typography,
  Grid,
  Chip,
  Alert,
  CircularProgress,
  Paper,
  Divider,
} from '@mui/material';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { ModularThemeLoader, useModularTheme } from '../utils/modularThemeLoader';
import { ModularNavigation } from './ModularNavigation';
import { ConfigurationManager } from '@open-verifiable-did-linked-website-renderer/core';

interface ModularThemeDemoProps {
  themeConfig?: any;
  onThemeChange?: (themeId: string) => void;
}

export const ModularThemeDemo: React.FC<ModularThemeDemoProps> = ({
  themeConfig,
  onThemeChange,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [configurations, setConfigurations] = useState<Map<string, any>>(new Map());
  const [theme, setTheme] = useState(createTheme());
  const [navigation, setNavigation] = useState<any>(null);
  const [layout, setLayout] = useState<any>(null);

  // Load modular theme when themeConfig changes
  useEffect(() => {
    if (!themeConfig || !ModularThemeLoader.isModularTheme(themeConfig)) {
      return;
    }

    const loadModularTheme = async () => {
      setLoading(true);
      setError(null);

      try {
        const loader = new ModularThemeLoader({
          cache: true,
          timeout: 10000,
          retries: 3,
          verifySignature: false, // Disable for demo
          fallbackToEmbedded: true,
        });

        const result = await loader.loadModularTheme(themeConfig);
        
        setTheme(result.theme);
        setNavigation(result.navigation);
        setLayout(result.layout);
        
        if (result.error) {
          setError(result.error);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load modular theme');
        console.error('Modular theme loading error:', err);
      } finally {
        setLoading(false);
      }
    };

    loadModularTheme();
  }, [themeConfig]);

  // Get configuration details for display
  const getConfigurationDetails = () => {
    if (!themeConfig?.configurations) return [];

    return Object.entries(themeConfig.configurations).map(([type, config]: [string, any]) => ({
      type,
      uri: config.uri,
      version: config.version,
      required: config.required,
      loaded: configurations.has(type),
    }));
  };

  const configDetails = getConfigurationDetails();

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}>
        <Box sx={{ textAlign: 'center' }}>
          <CircularProgress size={60} />
          <Typography variant="h6" sx={{ mt: 2 }}>
            Loading Modular Theme...
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Fetching configuration components from DID-linked resources
          </Typography>
        </Box>
      </Box>
    );
  }

  return (
    <ThemeProvider theme={theme}>
      <Box sx={{ p: 3 }}>
        <Typography variant="h4" gutterBottom>
          Modular Theme Configuration Demo
        </Typography>
        
        {error && (
          <Alert severity="error" sx={{ mb: 3 }}>
            {error}
          </Alert>
        )}

        <Grid container spacing={3}>
          {/* Theme Information */}
          <Grid item xs={12} md={6}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Theme Information
                </Typography>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  <strong>Name:</strong> {themeConfig?.name || 'Unknown'}
                </Typography>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  <strong>Version:</strong> {themeConfig?.version || 'Unknown'}
                </Typography>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  <strong>Author:</strong> {themeConfig?.author || 'Unknown'}
                </Typography>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  <strong>Description:</strong> {themeConfig?.description || 'No description'}
                </Typography>
                
                {themeConfig?.tags && (
                  <Box sx={{ mt: 2 }}>
                    <Typography variant="body2" color="text.secondary" gutterBottom>
                      <strong>Tags:</strong>
                    </Typography>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                      {themeConfig.tags.map((tag: string) => (
                        <Chip key={tag} label={tag} size="small" />
                      ))}
                    </Box>
                  </Box>
                )}
              </CardContent>
            </Card>
          </Grid>

          {/* Configuration Components */}
          <Grid item xs={12} md={6}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Configuration Components
                </Typography>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  This theme uses {configDetails.length} separate configuration components:
                </Typography>
                
                <Box sx={{ mt: 2 }}>
                  {configDetails.map((config) => (
                    <Paper
                      key={config.type}
                      sx={{
                        p: 2,
                        mb: 1,
                        backgroundColor: config.loaded ? 'success.light' : 'warning.light',
                        border: 1,
                        borderColor: config.loaded ? 'success.main' : 'warning.main',
                      }}
                    >
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Box>
                          <Typography variant="subtitle2">
                            {config.type}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {config.uri}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" display="block">
                            Version: {config.version} • {config.required ? 'Required' : 'Optional'}
                          </Typography>
                        </Box>
                        <Chip
                          label={config.loaded ? 'Loaded' : 'Not Loaded'}
                          color={config.loaded ? 'success' : 'warning'}
                          size="small"
                        />
                      </Box>
                    </Paper>
                  ))}
                </Box>
              </CardContent>
            </Card>
          </Grid>

          {/* Navigation Preview */}
          {navigation && (
            <Grid item xs={12}>
              <Card>
                <CardContent>
                  <Typography variant="h6" gutterBottom>
                    Navigation Configuration
                  </Typography>
                  <Typography variant="body2" color="text.secondary" gutterBottom>
                    Navigation structure loaded from DID-linked resource:
                  </Typography>
                  
                  <Box sx={{ mt: 2 }}>
                    <ModularNavigation
                      navigationConfig={navigation}
                      themeConfig={themeConfig}
                      onThemeChange={onThemeChange}
                      currentTheme={themeConfig?.id}
                      availableThemes={['sunset-warm-modular', 'default-light']}
                    />
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          )}

          {/* Theme Preview */}
          <Grid item xs={12}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Theme Preview
                </Typography>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  Applied theme with modular configurations:
                </Typography>
                
                <Box sx={{ mt: 2 }}>
                  <Grid container spacing={2}>
                    <Grid item xs={12} sm={6} md={3}>
                      <Paper sx={{ p: 2, textAlign: 'center' }}>
                        <Typography variant="h6" color="primary">
                          Primary Color
                        </Typography>
                        <Box
                          sx={{
                            width: 60,
                            height: 60,
                            backgroundColor: 'primary.main',
                            borderRadius: 1,
                            mx: 'auto',
                            mt: 1,
                          }}
                        />
                      </Paper>
                    </Grid>
                    
                    <Grid item xs={12} sm={6} md={3}>
                      <Paper sx={{ p: 2, textAlign: 'center' }}>
                        <Typography variant="h6" color="secondary">
                          Secondary Color
                        </Typography>
                        <Box
                          sx={{
                            width: 60,
                            height: 60,
                            backgroundColor: 'secondary.main',
                            borderRadius: 1,
                            mx: 'auto',
                            mt: 1,
                          }}
                        />
                      </Paper>
                    </Grid>
                    
                    <Grid item xs={12} sm={6} md={3}>
                      <Paper sx={{ p: 2, textAlign: 'center' }}>
                        <Typography variant="h6">
                          Typography
                        </Typography>
                        <Typography variant="h4" sx={{ mt: 1 }}>
                          Aa
                        </Typography>
                      </Paper>
                    </Grid>
                    
                    <Grid item xs={12} sm={6} md={3}>
                      <Paper sx={{ p: 2, textAlign: 'center' }}>
                        <Typography variant="h6">
                          Components
                        </Typography>
                        <Button variant="contained" sx={{ mt: 1 }}>
                          Button
                        </Button>
                      </Paper>
                    </Grid>
                  </Grid>
                </Box>
              </CardContent>
            </Card>
          </Grid>

          {/* Benefits */}
          <Grid item xs={12}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Benefits of Modular Configuration
                </Typography>
                <Grid container spacing={2}>
                  <Grid item xs={12} md={4}>
                    <Typography variant="subtitle2" gutterBottom>
                      🧩 Modularity
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Each configuration aspect can be managed independently and reused across themes.
                    </Typography>
                  </Grid>
                  
                  <Grid item xs={12} md={4}>
                    <Typography variant="subtitle2" gutterBottom>
                      🔒 Verifiability
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Each configuration is cryptographically verifiable through DID-linked resources.
                    </Typography>
                  </Grid>
                  
                  <Grid item xs={12} md={4}>
                    <Typography variant="subtitle2" gutterBottom>
                      ⚡ Performance
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Load only needed configurations and cache them for better performance.
                    </Typography>
                  </Grid>
                  
                  <Grid item xs={12} md={4}>
                    <Typography variant="subtitle2" gutterBottom>
                      🔄 Composability
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Mix and match configurations from different sources and trusted parties.
                    </Typography>
                  </Grid>
                  
                  <Grid item xs={12} md={4}>
                    <Typography variant="subtitle2" gutterBottom>
                      📦 Versioning
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Individual configuration components can be versioned and updated separately.
                    </Typography>
                  </Grid>
                  
                  <Grid item xs={12} md={4}>
                    <Typography variant="subtitle2" gutterBottom>
                      🌐 Decentralization
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Configurations can be managed by different trusted parties in a decentralized manner.
                    </Typography>
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </Box>
    </ThemeProvider>
  );
};

export default ModularThemeDemo;
