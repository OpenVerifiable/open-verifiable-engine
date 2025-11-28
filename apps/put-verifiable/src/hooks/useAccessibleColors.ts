import { useTheme } from '@mui/material';
import { useMemo } from 'react';
import { getAccessibleTextColor, getContrastRatio, meetsContrastStandard } from '../utils/contrastUtils';

interface AccessibleColors {
  text: string;
  textSecondary: string;
  activeText: string;
  background: string;
  backgroundHover: string;
  border: string;
  isHighContrast: boolean;
  contrastRatio: number;
}

/**
 * Hook that provides accessible colors based on the current theme and background.
 * Automatically adjusts colors to ensure WCAG compliance.
 */
export function useAccessibleColors(customBackground?: string): AccessibleColors {
  const theme = useTheme();
  
  return useMemo(() => {
    // Determine the effective background color
    const backgroundColor = customBackground || theme.palette.background.default;
    
    // Get the primary text color from theme
    const defaultTextColor = theme.palette.text.primary;
    const defaultSecondaryColor = theme.palette.text.secondary;
    
    // Check current contrast ratios
    const textRatio = getContrastRatio(defaultTextColor, backgroundColor);
    const secondaryRatio = getContrastRatio(defaultSecondaryColor, backgroundColor);
    
    // Determine if we need high contrast mode
    const needsHighContrast = !meetsContrastStandard(defaultTextColor, backgroundColor, 'AA');
    
    let textColor = defaultTextColor;
    let textSecondary = defaultSecondaryColor;
    
    if (needsHighContrast) {
      // Use high contrast colors
      const highContrastColor = getAccessibleTextColor(backgroundColor);
      textColor = highContrastColor;
      
      // For secondary text, use the same color with reduced opacity or a slightly less contrasting version
      if (highContrastColor === '#ffffff') {
        textSecondary = 'rgba(255, 255, 255, 0.7)';
      } else {
        textSecondary = 'rgba(0, 0, 0, 0.6)';
      }
    }
    
    // Active/selected text should have even higher contrast
    const activeTextColor = needsHighContrast 
      ? textColor 
      : theme.palette.primary.main;
    
    // Ensure active color has sufficient contrast
    const activeColor = meetsContrastStandard(activeTextColor, backgroundColor, 'AA')
      ? activeTextColor
      : textColor;
    
    // Background colors for hover states
    const backgroundHover = needsHighContrast
      ? (textColor === '#ffffff' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.04)')
      : theme.palette.action.hover;
    
    // Border color
    const borderColor = needsHighContrast
      ? (textColor === '#ffffff' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.12)')
      : theme.palette.divider;
    
    return {
      text: textColor,
      textSecondary,
      activeText: activeColor,
      background: backgroundColor,
      backgroundHover,
      border: borderColor,
      isHighContrast: needsHighContrast,
      contrastRatio: textRatio,
    };
  }, [theme, customBackground]);
}

/**
 * Hook specifically for navigation components that need to adapt to various theme backgrounds
 */
export function useNavigationColors(backgroundColor?: string) {
  const theme = useTheme();
  const colors = useAccessibleColors(backgroundColor);
  
  return useMemo(() => ({
    ...colors,
    // Navigation-specific color variants
    navText: colors.text,
    navTextHover: colors.activeText,
    navTextActive: colors.activeText,
    navBackground: colors.background,
    navBackgroundHover: colors.backgroundHover,
    navBorder: colors.border,
    
    // Status icon colors that work with the background
    statusSuccess: colors.isHighContrast ? '#4caf50' : theme.palette.success.main,
    statusError: colors.isHighContrast ? '#f44336' : theme.palette.error.main,
    statusWarning: colors.isHighContrast ? '#ff9800' : theme.palette.warning.main,
    
    // Logo/brand colors
    brandColor: colors.isHighContrast ? colors.text : theme.palette.primary.main,
  }), [colors, theme]);
}
