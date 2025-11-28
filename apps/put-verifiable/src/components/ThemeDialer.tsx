import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Grid,
  Chip,
  Paper,
  IconButton,
  Tooltip,
  Fade,
  Slide,
  useTheme,
  alpha,
} from '@mui/material';
import {
  Palette as PaletteIcon,
  Visibility as VisibilityIcon,
  Check as CheckIcon,
  ArrowForward as ArrowForwardIcon,
} from '@mui/icons-material';
import { useTheme as useThemeContext } from '../contexts/ThemeContext';
import { ThemeConfig } from '../utils/themeLoader';

interface ThemeDialerProps {
  onThemeChange?: (theme: ThemeConfig) => void;
  showPreview?: boolean;
}

export const ThemeDialer: React.FC<ThemeDialerProps> = ({ 
  onThemeChange, 
  showPreview = true 
}) => {
  const { availableThemes, currentTheme, setTheme } = useThemeContext();
  const theme = useTheme();
  const [selectedTheme, setSelectedTheme] = useState<ThemeConfig | null>(currentTheme);
  const [previewMode, setPreviewMode] = useState(false);
  const [animationKey, setAnimationKey] = useState(0);

  // Show all available themes (loaded from DLR and defaults)
  const verifiableThemes = availableThemes;

  useEffect(() => {
    if (currentTheme) {
      setSelectedTheme(currentTheme);
    }
  }, [currentTheme]);

  const handleThemeSelect = (themeConfig: ThemeConfig) => {
    setSelectedTheme(themeConfig);
    setTheme(themeConfig.id);
    setAnimationKey(prev => prev + 1);
    
    if (onThemeChange) {
      onThemeChange(themeConfig);
    }
  };

  const handlePreviewToggle = () => {
    setPreviewMode(!previewMode);
  };

  const ThemePreviewCard: React.FC<{ themeConfig: ThemeConfig; isSelected: boolean }> = ({ 
    themeConfig, 
    isSelected 
  }) => {
    const preview = themeConfig.preview || {};
    const primaryColor = preview.primaryColor || themeConfig.materialUI?.palette?.primary?.main || '#1976d2';
    const secondaryColor = preview.secondaryColor || themeConfig.materialUI?.palette?.secondary?.main || '#dc004e';
    const isDark = themeConfig.materialUI?.palette?.mode === 'dark';

    return (
      <Card
        sx={{
          cursor: 'pointer',
          transition: 'all 0.3s ease',
          transform: isSelected ? 'scale(1.02)' : 'scale(1)',
          boxShadow: isSelected 
            ? `0 8px 32px ${alpha(primaryColor, 0.3)}`
            : '0 4px 16px rgba(0,0,0,0.1)',
          border: isSelected ? `2px solid ${primaryColor}` : '2px solid transparent',
          '&:hover': {
            transform: 'scale(1.05)',
            boxShadow: `0 8px 32px ${alpha(primaryColor, 0.2)}`,
          },
        }}
        onClick={() => handleThemeSelect(themeConfig)}
      >
        <CardContent sx={{ p: 2 }}>
          {/* Theme Preview */}
          <Box
            sx={{
              height: 120,
              borderRadius: 2,
              mb: 2,
              position: 'relative',
              overflow: 'hidden',
              background: isDark 
                ? 'linear-gradient(135deg, #1a1a1a 0%, #2d2d2d 100%)'
                : 'linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%)',
            }}
          >
            {/* Header Bar */}
            <Box
              sx={{
                height: 24,
                background: primaryColor,
                display: 'flex',
                alignItems: 'center',
                px: 1,
              }}
            >
              <Box
                sx={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: 'rgba(255,255,255,0.3)',
                  mr: 0.5,
                }}
              />
              <Box
                sx={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: 'rgba(255,255,255,0.3)',
                  mr: 0.5,
                }}
              />
              <Box
                sx={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: 'rgba(255,255,255,0.3)',
                }}
              />
            </Box>

            {/* Content Area */}
            <Box sx={{ p: 1.5, height: 'calc(100% - 24px)' }}>
              {/* Title Bar */}
              <Box
                sx={{
                  height: 12,
                  background: secondaryColor,
                  borderRadius: 1,
                  mb: 1,
                  opacity: 0.8,
                }}
              />
              
              {/* Content Lines */}
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                <Box
                  sx={{
                    height: 6,
                    background: isDark ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.2)',
                    borderRadius: 0.5,
                    width: '80%',
                  }}
                />
                <Box
                  sx={{
                    height: 6,
                    background: isDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.15)',
                    borderRadius: 0.5,
                    width: '60%',
                  }}
                />
                <Box
                  sx={{
                    height: 6,
                    background: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
                    borderRadius: 0.5,
                    width: '40%',
                  }}
                />
              </Box>

              {/* Button */}
              <Box
                sx={{
                  position: 'absolute',
                  bottom: 8,
                  right: 8,
                  width: 24,
                  height: 16,
                  background: primaryColor,
                  borderRadius: 1,
                }}
              />
            </Box>

            {/* Selection Indicator */}
            {isSelected && (
              <Fade in={isSelected}>
                <Box
                  sx={{
                    position: 'absolute',
                    top: 8,
                    right: 8,
                    background: primaryColor,
                    borderRadius: '50%',
                    width: 24,
                    height: 24,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'white',
                  }}
                >
                  <CheckIcon sx={{ fontSize: 16 }} />
                </Box>
              </Fade>
            )}
          </Box>

          {/* Theme Info */}
          <Box>
            <Typography variant="h6" sx={{ fontSize: '1rem', fontWeight: 600, mb: 0.5 }}>
              {themeConfig.name}
            </Typography>
            
            {themeConfig.description && (
              <Typography 
                variant="body2" 
                color="text.secondary" 
                sx={{ 
                  fontSize: '0.75rem',
                  mb: 1,
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}
              >
                {themeConfig.description}
              </Typography>
            )}

            {/* Tags */}
            {themeConfig.tags && themeConfig.tags.length > 0 && (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mb: 1 }}>
                {themeConfig.tags.slice(0, 3).map((tag) => (
                  <Chip
                    key={tag}
                    label={tag}
                    size="small"
                    variant="outlined"
                    sx={{ 
                      fontSize: '0.65rem',
                      height: 20,
                      '& .MuiChip-label': { px: 1 },
                    }}
                  />
                ))}
              </Box>
            )}

            {/* Color Palette */}
            <Box sx={{ display: 'flex', gap: 0.5, mb: 1 }}>
              <Box
                sx={{
                  width: 16,
                  height: 16,
                  borderRadius: '50%',
                  background: primaryColor,
                  border: '1px solid rgba(0,0,0,0.1)',
                }}
                title="Primary Color"
              />
              <Box
                sx={{
                  width: 16,
                  height: 16,
                  borderRadius: '50%',
                  background: secondaryColor,
                  border: '1px solid rgba(0,0,0,0.1)',
                }}
                title="Secondary Color"
              />
              <Box
                sx={{
                  width: 16,
                  height: 16,
                  borderRadius: '50%',
                  background: isDark ? '#1a1a1a' : '#f8f9fa',
                  border: '1px solid rgba(0,0,0,0.1)',
                }}
                title="Background"
              />
            </Box>

            {/* Author */}
            {themeConfig.author && (
              <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.65rem' }}>
                by {themeConfig.author}
              </Typography>
            )}
          </Box>
        </CardContent>
      </Card>
    );
  };

  const ThemeCompactCard: React.FC<{ themeConfig: ThemeConfig; isSelected: boolean }> = ({ 
    themeConfig, 
    isSelected 
  }) => {
    const primary = themeConfig.materialUI?.palette?.primary?.main || '#1976d2';
    return (
      <Card
        sx={{
          cursor: 'pointer',
          transition: 'all 0.2s ease',
          transform: isSelected ? 'scale(1.02)' : 'scale(1)',
          border: isSelected ? `2px solid ${primary}` : '2px solid transparent',
          '&:hover': { transform: 'scale(1.03)' },
        }}
        onClick={() => handleThemeSelect(themeConfig)}
      >
        <CardContent sx={{ p: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
            <Box sx={{ width: 24, height: 24, borderRadius: 1, background: primary }} />
            <Typography variant="h6" sx={{ fontSize: '1rem', fontWeight: 600 }}>
              {themeConfig.name}
            </Typography>
          </Box>
          {themeConfig.description && (
            <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.75rem', mb: 1 }}>
              {themeConfig.description}
            </Typography>
          )}
          {themeConfig.tags && themeConfig.tags.length > 0 && (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
              {themeConfig.tags.slice(0, 3).map(tag => (
                <Chip key={tag} label={tag} size="small" variant="outlined" sx={{ fontSize: '0.65rem', height: 20, '& .MuiChip-label': { px: 1 } }} />
              ))}
            </Box>
          )}
        </CardContent>
      </Card>
    );
  };

  return (
    <Box sx={{ width: '100%' }}>
      {/* Header */}
      <Box sx={{ mb: 3, textAlign: 'center' }}>
        <Typography variant="h4" component="h2" gutterBottom sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1 }}>
          <PaletteIcon color="primary" />
          Verifiable Website Themes
        </Typography>
        <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 600, mx: 'auto' }}>
          Explore different styling options for verifiable websites. Each theme is cryptographically verified 
          and can be applied to demonstrate how content can be presented in various distinct ways while 
          maintaining verifiability and authenticity.
        </Typography>
      </Box>

      {/* Controls */}
      <Box sx={{ display: 'flex', justifyContent: 'center', mb: 3, gap: 2 }}>
        <Button
          variant={previewMode ? 'contained' : 'outlined'}
          startIcon={<VisibilityIcon />}
          onClick={handlePreviewToggle}
          size="small"
        >
          {previewMode ? 'Hide Preview' : 'Show Preview'}
        </Button>
      </Box>

      {/* Theme Grid */}
      <Slide direction="up" in={true} timeout={800}>
        <Grid container spacing={3} sx={{ mb: 4 }}>
          {verifiableThemes.map((themeConfig, index) => (
            <Grid item xs={12} sm={6} md={4} key={themeConfig.id}>
              <Slide 
                direction="up" 
                in={true} 
                timeout={600 + index * 100}
                style={{ transitionDelay: `${index * 100}ms` }}
              >
                <div>
                  {previewMode ? (
                    <ThemePreviewCard 
                      themeConfig={themeConfig} 
                      isSelected={selectedTheme?.id === themeConfig.id}
                    />
                  ) : (
                    <ThemeCompactCard 
                      themeConfig={themeConfig} 
                      isSelected={selectedTheme?.id === themeConfig.id}
                    />
                  )}
                </div>
              </Slide>
            </Grid>
          ))}
        </Grid>
      </Slide>

      {/* Selected Theme Details */}
      {selectedTheme && (
        <Fade in={!!selectedTheme} timeout={500}>
          <Paper
            elevation={2}
            sx={{
              p: 3,
              background: `linear-gradient(135deg, ${alpha(selectedTheme.materialUI?.palette?.primary?.main || '#1976d2', 0.05)} 0%, ${alpha(selectedTheme.materialUI?.palette?.secondary?.main || '#dc004e', 0.05)} 100%)`,
              border: `1px solid ${alpha(selectedTheme.materialUI?.palette?.primary?.main || '#1976d2', 0.2)}`,
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
              <Box
                sx={{
                  width: 40,
                  height: 40,
                  borderRadius: 2,
                  background: selectedTheme.materialUI?.palette?.primary?.main || '#1976d2',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'white',
                }}
              >
                <PaletteIcon />
              </Box>
              <Box>
                <Typography variant="h5" component="h3">
                  {selectedTheme.name}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {selectedTheme.description}
                </Typography>
              </Box>
            </Box>

            <Grid container spacing={2}>
              <Grid item xs={12} md={6}>
                <Typography variant="subtitle2" gutterBottom>
                  Theme Details
                </Typography>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">Version:</Typography>
                    <Typography variant="body2">{selectedTheme.version || '1.0.0'}</Typography>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">Author:</Typography>
                    <Typography variant="body2">{selectedTheme.author || 'Unknown'}</Typography>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">Mode:</Typography>
                    <Typography variant="body2" sx={{ textTransform: 'capitalize' }}>
                      {selectedTheme.materialUI?.palette?.mode || 'light'}
                    </Typography>
                  </Box>
                </Box>
              </Grid>
              
              <Grid item xs={12} md={6}>
                <Typography variant="subtitle2" gutterBottom>
                  Color Palette
                </Typography>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5 }}>
                    <Box
                      sx={{
                        width: 32,
                        height: 32,
                        borderRadius: 1,
                        background: selectedTheme.materialUI?.palette?.primary?.main || '#1976d2',
                        border: '1px solid rgba(0,0,0,0.1)',
                      }}
                    />
                    <Typography variant="caption" sx={{ fontSize: '0.65rem' }}>
                      Primary
                    </Typography>
                  </Box>
                  <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5 }}>
                    <Box
                      sx={{
                        width: 32,
                        height: 32,
                        borderRadius: 1,
                        background: selectedTheme.materialUI?.palette?.secondary?.main || '#dc004e',
                        border: '1px solid rgba(0,0,0,0.1)',
                      }}
                    />
                    <Typography variant="caption" sx={{ fontSize: '0.65rem' }}>
                      Secondary
                    </Typography>
                  </Box>
                  <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5 }}>
                    <Box
                      sx={{
                        width: 32,
                        height: 32,
                        borderRadius: 1,
                        background: selectedTheme.materialUI?.palette?.background?.default || '#f5f5f5',
                        border: '1px solid rgba(0,0,0,0.1)',
                      }}
                    />
                    <Typography variant="caption" sx={{ fontSize: '0.65rem' }}>
                      Background
                    </Typography>
                  </Box>
                </Box>
              </Grid>
            </Grid>

            {selectedTheme.tags && selectedTheme.tags.length > 0 && (
              <Box sx={{ mt: 2 }}>
                <Typography variant="subtitle2" gutterBottom>
                  Tags
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                  {selectedTheme.tags.map((tag) => (
                    <Chip
                      key={tag}
                      label={tag}
                      size="small"
                      variant="outlined"
                      sx={{ fontSize: '0.75rem' }}
                    />
                  ))}
                </Box>
              </Box>
            )}
          </Paper>
        </Fade>
      )}

      {/* Call to Action */}
      <Box sx={{ textAlign: 'center', mt: 4 }}>
        <Typography variant="body1" color="text.secondary" sx={{ mb: 2 }}>
          Each theme demonstrates how verifiable content can be styled while maintaining cryptographic integrity.
        </Typography>
        <Button
          variant="contained"
          endIcon={<ArrowForwardIcon />}
          size="large"
          sx={{ 
            background: `linear-gradient(45deg, ${theme.palette.primary.main} 30%, ${theme.palette.secondary.main} 90%)`,
            '&:hover': {
              background: `linear-gradient(45deg, ${theme.palette.primary.dark} 30%, ${theme.palette.secondary.dark} 90%)`,
            },
          }}
        >
          Learn More About Verifiable Theming
        </Button>
      </Box>
    </Box>
  );
};

export default ThemeDialer;
