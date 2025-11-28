import React from 'react';
import { Box, BoxProps, useTheme } from '@mui/material';
import { getAccessibleTextColor, getContrastRatio, meetsContrastStandard } from '../utils/contrastUtils';

interface AccessibleTextProps extends Omit<BoxProps, 'color'> {
  backgroundColor?: string;
  minContrastRatio?: number;
  level?: 'AA' | 'AAA';
  size?: 'normal' | 'large';
  fallbackColor?: string;
  monitorContrast?: boolean;
}

/**
 * A component that automatically ensures text has sufficient contrast against its background.
 * Useful for dynamic themes where background colors may vary significantly.
 */
export const AccessibleText: React.FC<AccessibleTextProps> = ({
  backgroundColor,
  minContrastRatio = 4.5,
  level = 'AA',
  size = 'normal',
  fallbackColor,
  monitorContrast = process.env.NODE_ENV === 'development',
  children,
  sx,
  ...props
}) => {
  const theme = useTheme();
  
  // Get the effective background color
  const effectiveBgColor = React.useMemo(() => {
    if (backgroundColor) return backgroundColor;
    
    // Try to get from theme
    return theme.palette.background.default;
  }, [backgroundColor, theme.palette.background.default]);
  
  // Calculate the best text color
  const textColor = React.useMemo(() => {
    const defaultTextColor = theme.palette.text.primary;
    
    // Check if current text color has sufficient contrast
    if (meetsContrastStandard(defaultTextColor, effectiveBgColor, level, size)) {
      return defaultTextColor;
    }
    
    // If not, get the most accessible color
    const accessibleColor = getAccessibleTextColor(effectiveBgColor);
    
    // If we have a fallback color, check if it's better
    if (fallbackColor) {
      const fallbackRatio = getContrastRatio(fallbackColor, effectiveBgColor);
      const accessibleRatio = getContrastRatio(accessibleColor, effectiveBgColor);
      
      if (fallbackRatio >= minContrastRatio && fallbackRatio > accessibleRatio) {
        return fallbackColor;
      }
    }
    
    return accessibleColor;
  }, [theme.palette.text.primary, effectiveBgColor, level, size, fallbackColor, minContrastRatio]);
  
  // Monitor contrast in development
  React.useEffect(() => {
    if (monitorContrast) {
      const ratio = getContrastRatio(textColor, effectiveBgColor);
      const meets = meetsContrastStandard(textColor, effectiveBgColor, level, size);
      
      if (!meets) {
        console.warn(
          `⚠️ AccessibleText: Insufficient contrast detected\n` +
          `Text: ${textColor}, Background: ${effectiveBgColor}\n` +
          `Ratio: ${ratio.toFixed(2)} (target: ${minContrastRatio})\n` +
          `Level: ${level}, Size: ${size}`
        );
      }
    }
  }, [textColor, effectiveBgColor, level, size, minContrastRatio, monitorContrast]);
  
  return (
    <Box
      {...props}
      sx={{
        color: textColor,
        ...sx,
      }}
    >
      {children}
    </Box>
  );
};

export default AccessibleText;
