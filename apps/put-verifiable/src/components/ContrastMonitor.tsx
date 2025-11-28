import React, { useEffect, useState } from 'react';
import { 
  Box, 
  Fab, 
  Drawer, 
  Typography, 
  List, 
  ListItem, 
  ListItemText,
  Chip,
  IconButton,
  Tooltip,
  Alert,
  Switch,
  FormControlLabel,
} from '@mui/material';
import { 
  Visibility as VisibilityIcon,
  Close as CloseIcon,
  Warning as WarningIcon,
  CheckCircle as CheckIcon,
} from '@mui/icons-material';
import { getContrastRatio, meetsContrastStandard } from '../utils/contrastUtils';

interface ContrastIssue {
  element: string;
  selector: string;
  foreground: string;
  background: string;
  ratio: number;
  meetsAA: boolean;
  meetsAAA: boolean;
}

/**
 * Development tool for monitoring contrast issues across the application.
 * Only shows in development mode.
 */
export const ContrastMonitor: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [issues, setIssues] = useState<ContrastIssue[]>([]);
  const [isEnabled, setIsEnabled] = useState(
    localStorage.getItem('contrastMonitorEnabled') === 'true'
  );

  // Don't render in production
  if (process.env.NODE_ENV !== 'development') {
    return null;
  }

  // Scan for contrast issues
  const scanForIssues = () => {
    if (!isEnabled) return;

    const elements = document.querySelectorAll('*');
    const foundIssues: ContrastIssue[] = [];

    elements.forEach((element, index) => {
      const computed = getComputedStyle(element);
      const color = computed.color;
      const backgroundColor = computed.backgroundColor;
      
      // Skip elements without meaningful colors
      if (color === 'rgba(0, 0, 0, 0)' || backgroundColor === 'rgba(0, 0, 0, 0)') {
        return;
      }

      // Convert rgb() to hex for analysis
      const rgbToHex = (rgb: string) => {
        if (rgb.startsWith('#')) return rgb;
        const match = rgb.match(/\d+/g);
        if (!match || match.length < 3) return rgb;
        const [r, g, b] = match.map(Number);
        return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
      };

      try {
        const hexColor = rgbToHex(color);
        const hexBg = rgbToHex(backgroundColor);
        
        if (hexColor === hexBg) return; // Skip same colors

        const ratio = getContrastRatio(hexColor, hexBg);
        const meetsAA = meetsContrastStandard(hexColor, hexBg, 'AA');
        const meetsAAA = meetsContrastStandard(hexColor, hexBg, 'AAA');

        if (!meetsAA && ratio > 1) {
          // Generate a meaningful selector
          let selector = element.tagName.toLowerCase();
          if (element.id) selector += `#${element.id}`;
          if (element.className) {
            const classes = element.className.toString().split(' ').slice(0, 2);
            selector += classes.map(c => `.${c}`).join('');
          }

          foundIssues.push({
            element: element.textContent?.slice(0, 50) || selector,
            selector,
            foreground: hexColor,
            background: hexBg,
            ratio,
            meetsAA,
            meetsAAA,
          });
        }
      } catch (error) {
        // Skip elements that can't be analyzed
      }
    });

    // Remove duplicates and sort by severity
    const uniqueIssues = foundIssues
      .filter((issue, index, self) => 
        index === self.findIndex(i => i.selector === issue.selector && i.foreground === issue.foreground)
      )
      .sort((a, b) => a.ratio - b.ratio);

    setIssues(uniqueIssues.slice(0, 20)); // Limit to top 20 issues
  };

  useEffect(() => {
    if (!isEnabled) return;

    // Initial scan
    setTimeout(scanForIssues, 1000);

    // Periodic scanning
    const interval = setInterval(scanForIssues, 5000);

    return () => clearInterval(interval);
  }, [isEnabled]);

  const handleToggleEnabled = (enabled: boolean) => {
    setIsEnabled(enabled);
    localStorage.setItem('contrastMonitorEnabled', enabled.toString());
    if (enabled) {
      scanForIssues();
    } else {
      setIssues([]);
    }
  };

  const getSeverityColor = (ratio: number) => {
    if (ratio < 2) return 'error';
    if (ratio < 3) return 'warning';
    if (ratio < 4.5) return 'info';
    return 'success';
  };

  return (
    <>
      <Fab
        color="secondary"
        size="small"
        onClick={() => setIsOpen(true)}
        sx={{
          position: 'fixed',
          bottom: 80,
          right: 24,
          zIndex: 1300,
          opacity: 0.8,
          '&:hover': { opacity: 1 },
        }}
      >
        <VisibilityIcon />
      </Fab>

      <Drawer
        anchor="right"
        open={isOpen}
        onClose={() => setIsOpen(false)}
        PaperProps={{
          sx: { width: { xs: '100%', sm: 400 } }
        }}
      >
        <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
            <Typography variant="h6">Contrast Monitor</Typography>
            <IconButton onClick={() => setIsOpen(false)} size="small">
              <CloseIcon />
            </IconButton>
          </Box>
          
          <FormControlLabel
            control={
              <Switch
                checked={isEnabled}
                onChange={(e) => handleToggleEnabled(e.target.checked)}
              />
            }
            label="Enable monitoring"
          />
        </Box>

        <Box sx={{ flex: 1, overflow: 'auto', p: 2 }}>
          {!isEnabled ? (
            <Alert severity="info">
              Enable monitoring to scan for contrast issues across the application.
            </Alert>
          ) : issues.length === 0 ? (
            <Box sx={{ textAlign: 'center', py: 4 }}>
              <CheckIcon color="success" sx={{ fontSize: 48, mb: 2 }} />
              <Typography variant="h6" color="success.main">
                No Contrast Issues Found
              </Typography>
              <Typography variant="body2" color="text.secondary">
                All scanned elements meet WCAG AA standards.
              </Typography>
            </Box>
          ) : (
            <>
              <Alert severity="warning" sx={{ mb: 2 }}>
                Found {issues.length} contrast issues that may affect readability.
              </Alert>
              
              <List>
                {issues.map((issue, index) => (
                  <ListItem key={index} divider>
                    <ListItemText
                      primary={
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                          <Typography variant="body2" noWrap sx={{ flex: 1 }}>
                            {issue.element}
                          </Typography>
                          <Chip
                            label={`${issue.ratio.toFixed(2)}:1`}
                            color={getSeverityColor(issue.ratio)}
                            size="small"
                          />
                        </Box>
                      }
                      secondary={
                        <Box>
                          <Typography variant="caption" display="block">
                            {issue.selector}
                          </Typography>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5 }}>
                            <Box
                              sx={{
                                width: 16,
                                height: 16,
                                backgroundColor: issue.foreground,
                                border: '1px solid #ccc',
                              }}
                            />
                            <Typography variant="caption">on</Typography>
                            <Box
                              sx={{
                                width: 16,
                                height: 16,
                                backgroundColor: issue.background,
                                border: '1px solid #ccc',
                              }}
                            />
                            <Typography variant="caption" color="text.secondary">
                              Needs ≥4.5:1
                            </Typography>
                          </Box>
                        </Box>
                      }
                    />
                  </ListItem>
                ))}
              </List>
            </>
          )}
        </Box>

        <Box sx={{ p: 2, borderTop: 1, borderColor: 'divider' }}>
          <Typography variant="caption" color="text.secondary">
            Development tool - monitors WCAG AA compliance
          </Typography>
        </Box>
      </Drawer>
    </>
  );
};
