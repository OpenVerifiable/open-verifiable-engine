import React, { useEffect, useRef, useState, forwardRef } from 'react';
import {
  Box,
  BoxProps,
  Tooltip,
  Alert,
  Chip,
  Paper,
  Typography,
  Button,
  Collapse,
  IconButton,
  useTheme,
} from '@mui/material';
import {
  Warning as WarningIcon,
  CheckCircle as CheckIcon,
  Info as InfoIcon,
  ExpandMore as ExpandIcon,
  ExpandLess as CollapseIcon,
  ColorLens as ColorIcon,
} from '@mui/icons-material';
import {
  getContrastRatio,
  meetsContrastStandard,
  getAccessibleTextColor,
  ensureContrast,
  useContrastMonitor,
} from '../utils/contrastUtils';

interface AccessibilityIssue {
  type: 'contrast' | 'color' | 'focus' | 'aria';
  severity: 'error' | 'warning' | 'info';
  message: string;
  recommendation?: string;
  element?: string;
  ratio?: number;
  colors?: {
    foreground: string;
    background: string;
    recommended?: string;
  };
}

interface AccessibilityWrapperProps extends BoxProps {
  /** Enable accessibility monitoring (default: true in development) */
  enabled?: boolean;
  /** Minimum contrast ratio to enforce (default: 4.5) */
  minContrastRatio?: number;
  /** WCAG level to check against */
  level?: 'AA' | 'AAA';
  /** Text size for contrast calculations */
  textSize?: 'normal' | 'large';
  /** Show inline warnings */
  showInlineWarnings?: boolean;
  /** Show accessibility panel */
  showPanel?: boolean;
  /** Custom background color to test against */
  testBackgroundColor?: string;
  /** Custom text color to test against */
  testTextColor?: string;
  /** Element label for debugging */
  label?: string;
  /** Auto-fix contrast issues */
  autoFix?: boolean;
  /** Callback when issues are detected */
  onIssuesDetected?: (issues: AccessibilityIssue[]) => void;
}

/**
 * Enhanced accessibility wrapper component that monitors and tests color contrast,
 * accessibility compliance, and provides real-time feedback and fixes.
 * 
 * Perfect for debugging theme issues and ensuring accessibility compliance.
 */
export const AccessibilityWrapper = forwardRef<HTMLDivElement, AccessibilityWrapperProps>(
  ({
    enabled = process.env.NODE_ENV === 'development',
    minContrastRatio = 4.5,
    level = 'AA',
    textSize = 'normal',
    showInlineWarnings = true,
    showPanel = false,
    testBackgroundColor,
    testTextColor,
    label,
    autoFix = false,
    onIssuesDetected,
    children,
    sx,
    ...props
  }, ref) => {
    const theme = useTheme();
    const elementRef = useRef<HTMLDivElement>(null);
    const [issues, setIssues] = useState<AccessibilityIssue[]>([]);
    const [panelOpen, setPanelOpen] = useState(false);
    const [computedColors, setComputedColors] = useState<{
      foreground: string;
      background: string;
    } | null>(null);

    // Don't render monitoring features in production unless explicitly enabled
    if (!enabled) {
      return (
        <Box ref={ref} {...props} sx={sx}>
          {children}
        </Box>
      );
    }

    // Scan for accessibility issues
    const scanAccessibility = React.useCallback(() => {
      const element = elementRef.current;
      if (!element) return;

      const foundIssues: AccessibilityIssue[] = [];
      const computed = getComputedStyle(element);
      
      // Get colors
      const textColor = testTextColor || computed.color;
      const bgColor = testBackgroundColor || computed.backgroundColor || theme.palette.background.default;

      // Update computed colors for display
      setComputedColors({
        foreground: textColor,
        background: bgColor,
      });

      // Convert RGB to hex for analysis
      const rgbToHex = (rgb: string): string => {
        if (rgb.startsWith('#')) return rgb;
        const match = rgb.match(/\d+/g);
        if (!match || match.length < 3) return rgb;
        const [r, g, b] = match.map(Number);
        return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
      };

      try {
        const hexForeground = rgbToHex(textColor);
        const hexBackground = rgbToHex(bgColor);

        if (hexForeground === hexBackground) {
          foundIssues.push({
            type: 'color',
            severity: 'error',
            message: 'Text and background colors are identical',
            recommendation: `Use ${getAccessibleTextColor(hexBackground)} for text`,
            colors: {
              foreground: hexForeground,
              background: hexBackground,
              recommended: getAccessibleTextColor(hexBackground),
            },
          });
        } else {
          // Check contrast ratio
          const ratio = getContrastRatio(hexForeground, hexBackground);
          const meetsAA = meetsContrastStandard(hexForeground, hexBackground, 'AA', textSize);
          const meetsAAA = meetsContrastStandard(hexForeground, hexBackground, 'AAA', textSize);
          const meetsTarget = ratio >= minContrastRatio;

          if (!meetsTarget || (level === 'AAA' && !meetsAAA) || (level === 'AA' && !meetsAA)) {
            const targetRatio = level === 'AAA' ? (textSize === 'large' ? 4.5 : 7) : (textSize === 'large' ? 3 : 4.5);
            
            foundIssues.push({
              type: 'contrast',
              severity: ratio < 3 ? 'error' : 'warning',
              message: `Insufficient contrast ratio: ${ratio.toFixed(2)}:1`,
              recommendation: `Needs ≥${targetRatio}:1 for WCAG ${level}. Use ${getAccessibleTextColor(hexBackground)} for better contrast`,
              ratio,
              colors: {
                foreground: hexForeground,
                background: hexBackground,
                recommended: getAccessibleTextColor(hexBackground),
              },
            });
          }
        }

        // Check for missing ARIA attributes
        if (element.getAttribute('role') === 'button' && !element.getAttribute('aria-label') && !element.textContent?.trim()) {
          foundIssues.push({
            type: 'aria',
            severity: 'warning',
            message: 'Button missing accessible label',
            recommendation: 'Add aria-label or visible text content',
          });
        }

        // Check focus indicators
        if (element.tabIndex >= 0 && !computed.outline && !computed.boxShadow.includes('focus')) {
          foundIssues.push({
            type: 'focus',
            severity: 'info',
            message: 'Element may be missing focus indicator',
            recommendation: 'Ensure focus states are clearly visible',
          });
        }

      } catch (error) {
        foundIssues.push({
          type: 'color',
          severity: 'error',
          message: 'Unable to analyze colors',
          recommendation: 'Check color format and ensure valid CSS colors',
        });
      }

      setIssues(foundIssues);
      onIssuesDetected?.(foundIssues);
    }, [testTextColor, testBackgroundColor, theme.palette.background.default, minContrastRatio, level, textSize, onIssuesDetected]);

    // Auto-fix contrast issues
    const applyAutoFix = React.useCallback(() => {
      if (!autoFix || !computedColors) return {};

      const contrastIssue = issues.find(issue => issue.type === 'contrast');
      if (contrastIssue?.colors?.recommended) {
        return {
          color: contrastIssue.colors.recommended,
        };
      }

      return {};
    }, [autoFix, computedColors, issues]);

    // Monitor for changes
    useEffect(() => {
      if (!enabled) return;

      // Initial scan
      const timer = setTimeout(scanAccessibility, 100);

      // Set up mutation observer to watch for changes
      const observer = new MutationObserver(scanAccessibility);
      if (elementRef.current) {
        observer.observe(elementRef.current, {
          attributes: true,
          attributeFilter: ['style', 'class'],
          subtree: true,
        });
      }

      return () => {
        clearTimeout(timer);
        observer.disconnect();
      };
    }, [enabled, scanAccessibility]);

    const getSeverityColor = (severity: AccessibilityIssue['severity']) => {
      switch (severity) {
        case 'error': return theme.palette.error.main;
        case 'warning': return theme.palette.warning.main;
        case 'info': return theme.palette.info.main;
        default: return theme.palette.text.secondary;
      }
    };

    const getSeverityIcon = (severity: AccessibilityIssue['severity']) => {
      switch (severity) {
        case 'error': return <WarningIcon color="error" />;
        case 'warning': return <WarningIcon color="warning" />;
        case 'info': return <InfoIcon color="info" />;
        default: return <CheckIcon color="success" />;
      }
    };

    const autoFixStyles = applyAutoFix();

    return (
      <Box
        ref={(node) => {
          if (elementRef) elementRef.current = node;
          if (ref) {
            if (typeof ref === 'function') ref(node);
            else ref.current = node;
          }
        }}
        {...props}
        sx={{
          position: 'relative',
          ...autoFixStyles,
          ...sx,
        }}
      >
        {children}

        {/* Inline Warning Indicators */}
        {showInlineWarnings && issues.length > 0 && (
          <Box
            sx={{
              position: 'absolute',
              top: -8,
              right: -8,
              zIndex: 1000,
            }}
          >
            <Tooltip
              title={
                <Box>
                  <Typography variant="subtitle2" gutterBottom>
                    Accessibility Issues ({issues.length})
                  </Typography>
                  {issues.slice(0, 3).map((issue, index) => (
                    <Typography key={index} variant="caption" display="block">
                      • {issue.message}
                    </Typography>
                  ))}
                  {issues.length > 3 && (
                    <Typography variant="caption" display="block">
                      ... and {issues.length - 3} more
                    </Typography>
                  )}
                </Box>
              }
            >
              <Chip
                icon={getSeverityIcon(issues[0]?.severity || 'error')}
                label={issues.length}
                size="small"
                color={issues[0]?.severity === 'error' ? 'error' : 'warning'}
                onClick={() => setPanelOpen(!panelOpen)}
                sx={{
                  cursor: 'pointer',
                  fontSize: '0.75rem',
                }}
              />
            </Tooltip>
          </Box>
        )}

        {/* Accessibility Panel */}
        {(showPanel || panelOpen) && (
          <Paper
            elevation={3}
            sx={{
              position: 'absolute',
              top: '100%',
              right: 0,
              mt: 1,
              p: 2,
              width: 350,
              maxHeight: 400,
              overflow: 'auto',
              zIndex: 1001,
              border: `1px solid ${theme.palette.divider}`,
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
              <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <ColorIcon /> Accessibility Report
              </Typography>
              <IconButton size="small" onClick={() => setPanelOpen(false)}>
                <CollapseIcon />
              </IconButton>
            </Box>

            {/* Element Info */}
            {label && (
              <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                Element: {label}
              </Typography>
            )}

            {/* Color Information */}
            {computedColors && (
              <Box sx={{ mb: 2 }}>
                <Typography variant="subtitle2" gutterBottom>
                  Color Analysis
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                  <Box
                    sx={{
                      width: 20,
                      height: 20,
                      backgroundColor: computedColors.foreground,
                      border: '1px solid #ccc',
                      borderRadius: 1,
                    }}
                  />
                  <Typography variant="caption">
                    Text: {computedColors.foreground}
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Box
                    sx={{
                      width: 20,
                      height: 20,
                      backgroundColor: computedColors.background,
                      border: '1px solid #ccc',
                      borderRadius: 1,
                    }}
                  />
                  <Typography variant="caption">
                    Background: {computedColors.background}
                  </Typography>
                </Box>
                {computedColors.foreground !== 'rgba(0, 0, 0, 0)' && computedColors.background !== 'rgba(0, 0, 0, 0)' && (
                  <Typography variant="caption" display="block" sx={{ mt: 1 }}>
                    Contrast Ratio: {getContrastRatio(computedColors.foreground, computedColors.background).toFixed(2)}:1
                  </Typography>
                )}
              </Box>
            )}

            {/* Issues List */}
            {issues.length === 0 ? (
              <Alert severity="success" sx={{ mb: 2 }}>
                <Typography variant="body2">
                  ✅ No accessibility issues detected
                </Typography>
              </Alert>
            ) : (
              <Box sx={{ mb: 2 }}>
                <Typography variant="subtitle2" gutterBottom>
                  Issues Found ({issues.length})
                </Typography>
                {issues.map((issue, index) => (
                  <Alert
                    key={index}
                    severity={issue.severity}
                    sx={{ mb: 1, '& .MuiAlert-message': { width: '100%' } }}
                  >
                    <Typography variant="body2" gutterBottom>
                      {issue.message}
                    </Typography>
                    {issue.recommendation && (
                      <Typography variant="caption" display="block" sx={{ mt: 0.5 }}>
                        💡 {issue.recommendation}
                      </Typography>
                    )}
                    {issue.colors && (
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1 }}>
                        <Box
                          sx={{
                            width: 12,
                            height: 12,
                            backgroundColor: issue.colors.foreground,
                            border: '1px solid #ccc',
                          }}
                        />
                        <Typography variant="caption">on</Typography>
                        <Box
                          sx={{
                            width: 12,
                            height: 12,
                            backgroundColor: issue.colors.background,
                            border: '1px solid #ccc',
                          }}
                        />
                        {issue.colors.recommended && (
                          <>
                            <Typography variant="caption">→</Typography>
                            <Box
                              sx={{
                                width: 12,
                                height: 12,
                                backgroundColor: issue.colors.recommended,
                                border: '1px solid #ccc',
                              }}
                            />
                          </>
                        )}
                      </Box>
                    )}
                  </Alert>
                ))}
              </Box>
            )}

            {/* Actions */}
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              <Button size="small" onClick={scanAccessibility}>
                Re-scan
              </Button>
              {issues.length > 0 && (
                <Button 
                  size="small" 
                  variant="outlined"
                  onClick={() => console.log('Accessibility Report:', { label, issues, computedColors })}
                >
                  Log Report
                </Button>
              )}
            </Box>
          </Paper>
        )}
      </Box>
    );
  }
);

AccessibilityWrapper.displayName = 'AccessibilityWrapper';

export default AccessibilityWrapper;
