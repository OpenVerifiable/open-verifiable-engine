import React, { useState } from 'react';
import {
  Box,
  Card,
  CardContent,
  CardMedia,
  Typography,
  Button,
  Grid,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  IconButton,
  Tooltip,
  Alert,
  CircularProgress,
} from '@mui/material';
import {
  Palette as PaletteIcon,
  Download as DownloadIcon,
  Info as InfoIcon,
  Close as CloseIcon,
} from '@mui/icons-material';
import { useTheme } from '../contexts/ThemeContext';
import { ThemeConfig } from '../utils/themeLoader';

interface ThemeSelectorProps {
  open: boolean;
  onClose: () => void;
}

export const ThemeSelector: React.FC<ThemeSelectorProps> = ({ open, onClose }) => {
  const { 
    currentTheme, 
    availableThemes, 
    setTheme, 
    loadThemeFromDLR,
    themeLoader 
  } = useTheme();
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dlrUri, setDlrUri] = useState('');

  const handleThemeSelect = (themeId: string) => {
    setTheme(themeId);
    onClose();
  };

  const handleLoadFromDLR = async () => {
    if (!dlrUri.trim()) {
      setError('Please enter a valid DLR URI');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await loadThemeFromDLR(dlrUri.trim());
      setDlrUri('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load theme from DLR');
    } finally {
      setLoading(false);
    }
  };

  const getThemePreview = (theme: ThemeConfig) => {
    return themeLoader.getThemePreview(theme);
  };

  const ThemeCard: React.FC<{ theme: ThemeConfig }> = ({ theme }) => {
    const preview = getThemePreview(theme);
    const isSelected = currentTheme?.id === theme.id;

    return (
      <Card
        sx={{
          cursor: 'pointer',
          border: isSelected ? 2 : 1,
          borderColor: isSelected ? 'primary.main' : 'divider',
          transition: 'all 0.2s ease',
          '&:hover': {
            transform: 'translateY(-2px)',
            boxShadow: 4,
          },
        }}
        onClick={() => handleThemeSelect(theme.id)}
      >
        <CardMedia
          sx={{
            height: 120,
            background: `linear-gradient(135deg, ${preview.primaryColor} 0%, ${preview.secondaryColor} 100%)`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
          }}
        >
          <PaletteIcon sx={{ fontSize: 40, color: 'white', opacity: 0.8 }} />
          {isSelected && (
            <Box
              sx={{
                position: 'absolute',
                top: 8,
                right: 8,
                backgroundColor: 'primary.main',
                borderRadius: '50%',
                width: 24,
                height: 24,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Typography variant="caption" sx={{ color: 'white', fontSize: '0.7rem' }}>
                ✓
              </Typography>
            </Box>
          )}
        </CardMedia>
        <CardContent sx={{ p: 2 }}>
          <Typography variant="h6" component="h3" gutterBottom>
            {theme.name}
          </Typography>
          {theme.description && (
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              {theme.description}
            </Typography>
          )}
          {theme.tags && theme.tags.length > 0 && (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mb: 1 }}>
              {theme.tags.slice(0, 3).map((tag) => (
                <Chip
                  key={tag}
                  label={tag}
                  size="small"
                  variant="outlined"
                  sx={{ fontSize: '0.7rem', height: 20 }}
                />
              ))}
              {theme.tags.length > 3 && (
                <Chip
                  label={`+${theme.tags.length - 3}`}
                  size="small"
                  variant="outlined"
                  sx={{ fontSize: '0.7rem', height: 20 }}
                />
              )}
            </Box>
          )}
          {theme.author && (
            <Typography variant="caption" color="text.secondary">
              by {theme.author}
            </Typography>
          )}
        </CardContent>
      </Card>
    );
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="lg"
      fullWidth
      PaperProps={{
        sx: { minHeight: '70vh' }
      }}
    >
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <PaletteIcon />
          <Typography variant="h6">Select Theme</Typography>
        </Box>
        <IconButton onClick={onClose} size="small">
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent>
        {/* Load from DLR Section */}
        <Box sx={{ mb: 3 }}>
          <Typography variant="h6" gutterBottom>
            Load Theme from DLR
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
            <TextField
              fullWidth
              label="DLR URI"
              placeholder="did:cheqd:testnet:theme-registry#theme-id"
              value={dlrUri}
              onChange={(e) => setDlrUri(e.target.value)}
              size="small"
              disabled={loading}
            />
            <Button
              variant="contained"
              onClick={handleLoadFromDLR}
              disabled={loading || !dlrUri.trim()}
              startIcon={loading ? <CircularProgress size={16} /> : <DownloadIcon />}
            >
              Load
            </Button>
          </Box>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
        </Box>

        {/* Available Themes */}
        <Typography variant="h6" gutterBottom>
          Available Themes ({availableThemes.length})
        </Typography>
        
        <Grid container spacing={2}>
          {availableThemes.map((theme) => (
            <Grid item xs={12} sm={6} md={4} key={theme.id}>
              <ThemeCard theme={theme} />
            </Grid>
          ))}
        </Grid>

        {availableThemes.length === 0 && (
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              py: 4,
              textAlign: 'center',
            }}
          >
            <PaletteIcon sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
            <Typography variant="h6" color="text.secondary" gutterBottom>
              No themes available
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Load themes from DLR or they will be loaded automatically
            </Typography>
          </Box>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
};

export default ThemeSelector;
