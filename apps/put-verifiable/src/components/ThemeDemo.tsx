import React, { useState } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Grid,
  Chip,
  Paper,
  Divider,
  Alert,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Switch,
  FormControlLabel,
  Slider,
  Stack,
} from '@mui/material';
import {
  Palette as PaletteIcon,
  Code as CodeIcon,
  Preview as PreviewIcon,
  Download as DownloadIcon,
} from '@mui/icons-material';
import { useTheme } from '../contexts/ThemeContext';
import { cssVariables } from '../utils/cssVariables';

export const ThemeDemo: React.FC = () => {
  const { currentTheme, availableThemes, setTheme, mode, toggleTheme } = useTheme();
  const [customCSS, setCustomCSS] = useState('');
  const [showCSS, setShowCSS] = useState(false);

  const handleApplyCustomCSS = () => {
    if (customCSS.trim()) {
      // Apply custom CSS to the document
      const style = document.createElement('style');
      style.id = 'custom-theme-demo-css';
      style.textContent = customCSS;
      
      // Remove existing custom CSS
      const existingStyle = document.getElementById('custom-theme-demo-css');
      if (existingStyle) {
        existingStyle.remove();
      }
      
      document.head.appendChild(style);
    }
  };

  const handleClearCustomCSS = () => {
    const existingStyle = document.getElementById('custom-theme-demo-css');
    if (existingStyle) {
      existingStyle.remove();
    }
    setCustomCSS('');
  };

  const getCurrentCSSVariables = () => {
    const variables = cssVariables.getAppVariable('--app-header-height') ? 
      Object.fromEntries(
        ['--app-header-height', '--app-sidebar-width', '--app-border-radius', '--app-shadow', '--app-transition']
          .map(name => [name, cssVariables.getAppVariable(name) || ''])
      ) : {};
    
    return variables;
  };

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <PaletteIcon />
        Theme System Demo
      </Typography>
      
      <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
        This demo showcases the enhanced theme system with DLR support, CSS variables, and custom styling capabilities.
      </Typography>

      <Grid container spacing={3}>
        {/* Current Theme Info */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Current Theme
              </Typography>
              
              {currentTheme ? (
                <Box>
                  <Typography variant="h5" color="primary" gutterBottom>
                    {currentTheme.name}
                  </Typography>
                  
                  {currentTheme.description && (
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      {currentTheme.description}
                    </Typography>
                  )}
                  
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
                    {currentTheme.tags?.map((tag) => (
                      <Chip key={tag} label={tag} size="small" variant="outlined" />
                    ))}
                  </Box>
                  
                  <Typography variant="body2" sx={{ mb: 1 }}>
                    <strong>Author:</strong> {currentTheme.author || 'Unknown'}
                  </Typography>
                  
                  <Typography variant="body2" sx={{ mb: 1 }}>
                    <strong>Version:</strong> {currentTheme.version || '1.0.0'}
                  </Typography>
                  
                  <Typography variant="body2">
                    <strong>Mode:</strong> {mode}
                  </Typography>
                </Box>
              ) : (
                <Typography color="text.secondary">No theme selected</Typography>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Theme Controls */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Theme Controls
              </Typography>
              
              <Stack spacing={2}>
                <FormControl fullWidth>
                  <InputLabel>Select Theme</InputLabel>
                  <Select
                    value={currentTheme?.id || ''}
                    onChange={(e) => setTheme(e.target.value)}
                    label="Select Theme"
                  >
                    {availableThemes.map((theme) => (
                      <MenuItem key={theme.id} value={theme.id}>
                        {theme.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                
                <FormControlLabel
                  control={
                    <Switch
                      checked={mode === 'dark'}
                      onChange={toggleTheme}
                    />
                  }
                  label={`${mode === 'dark' ? 'Dark' : 'Light'} Mode`}
                />
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        {/* CSS Variables Display */}
        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                CSS Variables
              </Typography>
              
              <Paper sx={{ p: 2, backgroundColor: 'grey.50', mb: 2 }}>
                <Typography variant="body2" component="pre" sx={{ fontFamily: 'monospace' }}>
                  {Object.entries(getCurrentCSSVariables())
                    .filter(([_, value]) => value)
                    .map(([name, value]) => `${name}: ${value};`)
                    .join('\n')}
                </Typography>
              </Paper>
              
              <Alert severity="info" sx={{ mb: 2 }}>
                CSS variables are automatically applied based on the current theme and can be customized for advanced styling.
              </Alert>
            </CardContent>
          </Card>
        </Grid>

        {/* Custom CSS Editor */}
        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                <Typography variant="h6">
                  Custom CSS
                </Typography>
                <Box>
                  <Button
                    variant="outlined"
                    size="small"
                    onClick={() => setShowCSS(!showCSS)}
                    startIcon={<CodeIcon />}
                    sx={{ mr: 1 }}
                  >
                    {showCSS ? 'Hide' : 'Show'} CSS
                  </Button>
                  <Button
                    variant="contained"
                    size="small"
                    onClick={handleApplyCustomCSS}
                    startIcon={<PreviewIcon />}
                    sx={{ mr: 1 }}
                  >
                    Apply
                  </Button>
                  <Button
                    variant="outlined"
                    size="small"
                    onClick={handleClearCustomCSS}
                    color="error"
                  >
                    Clear
                  </Button>
                </Box>
              </Box>
              
              {showCSS && (
                <TextField
                  fullWidth
                  multiline
                  rows={8}
                  value={customCSS}
                  onChange={(e) => setCustomCSS(e.target.value)}
                  placeholder="/* Add your custom CSS here */&#10;.custom-element {&#10;  background: var(--app-primary-color);&#10;  border-radius: var(--app-border-radius);&#10;}"
                  sx={{
                    '& .MuiInputBase-input': {
                      fontFamily: 'monospace',
                      fontSize: '0.875rem',
                    },
                  }}
                />
              )}
              
              <Alert severity="warning" sx={{ mt: 2 }}>
                Custom CSS is applied globally and will affect the entire application. Use with caution.
              </Alert>
            </CardContent>
          </Card>
        </Grid>

        {/* Theme Preview */}
        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Theme Preview
              </Typography>
              
              <Grid container spacing={2}>
                <Grid item xs={12} sm={6} md={3}>
                  <Paper sx={{ p: 2, textAlign: 'center' }}>
                    <Typography variant="h6" color="primary" gutterBottom>
                      Primary Color
                    </Typography>
                    <Box
                      sx={{
                        width: '100%',
                        height: 60,
                        backgroundColor: 'primary.main',
                        borderRadius: 1,
                        mb: 1,
                      }}
                    />
                    <Typography variant="caption">
                      {currentTheme?.materialUI?.palette?.primary?.main || 'N/A'}
                    </Typography>
                  </Paper>
                </Grid>
                
                <Grid item xs={12} sm={6} md={3}>
                  <Paper sx={{ p: 2, textAlign: 'center' }}>
                    <Typography variant="h6" color="secondary" gutterBottom>
                      Secondary Color
                    </Typography>
                    <Box
                      sx={{
                        width: '100%',
                        height: 60,
                        backgroundColor: 'secondary.main',
                        borderRadius: 1,
                        mb: 1,
                      }}
                    />
                    <Typography variant="caption">
                      {currentTheme?.materialUI?.palette?.secondary?.main || 'N/A'}
                    </Typography>
                  </Paper>
                </Grid>
                
                <Grid item xs={12} sm={6} md={3}>
                  <Paper sx={{ p: 2, textAlign: 'center' }}>
                    <Typography variant="h6" gutterBottom>
                      Background
                    </Typography>
                    <Box
                      sx={{
                        width: '100%',
                        height: 60,
                        backgroundColor: 'background.paper',
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: 1,
                        mb: 1,
                      }}
                    />
                    <Typography variant="caption">
                      {mode === 'dark' ? 'Dark' : 'Light'} Mode
                    </Typography>
                  </Paper>
                </Grid>
                
                <Grid item xs={12} sm={6} md={3}>
                  <Paper sx={{ p: 2, textAlign: 'center' }}>
                    <Typography variant="h6" gutterBottom>
                      Typography
                    </Typography>
                    <Box sx={{ mb: 1 }}>
                      <Typography variant="h6">Heading</Typography>
                      <Typography variant="body2">Body text</Typography>
                      <Typography variant="caption">Caption</Typography>
                    </Box>
                    <Typography variant="caption">
                      {currentTheme?.materialUI?.typography?.fontFamily || 'Default'}
                    </Typography>
                  </Paper>
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default ThemeDemo;
