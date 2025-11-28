/**
 * Utility functions for monitoring and ensuring color contrast accessibility
 */

// Convert hex to RGB
export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  } : null;
}

// Convert RGB to relative luminance
export function getLuminance(r: number, g: number, b: number): number {
  const [rs, gs, bs] = [r, g, b].map(c => {
    c = c / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

// Calculate contrast ratio between two colors
export function getContrastRatio(color1: string, color2: string): number {
  const rgb1 = hexToRgb(color1);
  const rgb2 = hexToRgb(color2);
  
  if (!rgb1 || !rgb2) return 1;
  
  const lum1 = getLuminance(rgb1.r, rgb1.g, rgb1.b);
  const lum2 = getLuminance(rgb2.r, rgb2.g, rgb2.b);
  
  const brightest = Math.max(lum1, lum2);
  const darkest = Math.min(lum1, lum2);
  
  return (brightest + 0.05) / (darkest + 0.05);
}

// Check if contrast meets WCAG standards
export function meetsContrastStandard(
  foreground: string, 
  background: string, 
  level: 'AA' | 'AAA' = 'AA',
  size: 'normal' | 'large' = 'normal'
): boolean {
  const ratio = getContrastRatio(foreground, background);
  
  if (level === 'AAA') {
    return size === 'large' ? ratio >= 4.5 : ratio >= 7;
  } else {
    return size === 'large' ? ratio >= 3 : ratio >= 4.5;
  }
}

// Get accessible text color for a background
export function getAccessibleTextColor(backgroundColor: string): string {
  const whiteRatio = getContrastRatio('#ffffff', backgroundColor);
  const blackRatio = getContrastRatio('#000000', backgroundColor);
  
  return whiteRatio > blackRatio ? '#ffffff' : '#000000';
}

// Get color with sufficient contrast
export function ensureContrast(
  foregroundColor: string,
  backgroundColor: string,
  targetRatio: number = 4.5
): string {
  const currentRatio = getContrastRatio(foregroundColor, backgroundColor);
  
  if (currentRatio >= targetRatio) {
    return foregroundColor;
  }
  
  // If contrast is insufficient, return high contrast alternative
  return getAccessibleTextColor(backgroundColor);
}

// Extract color from CSS or theme
export function extractColor(colorValue: string, theme?: any): string {
  // Handle CSS custom properties
  if (colorValue.startsWith('var(')) {
    const propName = colorValue.match(/var\(([^)]+)\)/)?.[1];
    if (propName && typeof document !== 'undefined') {
      const computedValue = getComputedStyle(document.documentElement)
        .getPropertyValue(propName).trim();
      if (computedValue) return computedValue;
    }
  }
  
  // Handle theme palette references
  if (theme && colorValue.includes('.')) {
    const [section, shade] = colorValue.split('.');
    const paletteSection = theme.palette?.[section];
    if (paletteSection && paletteSection[shade]) {
      return paletteSection[shade];
    }
  }
  
  return colorValue;
}

// Monitor contrast issues in development
export function monitorContrast(elementSelector: string): void {
  if (process.env.NODE_ENV !== 'development') return;
  
  const element = document.querySelector(elementSelector);
  if (!element) return;
  
  const computed = getComputedStyle(element);
  const color = computed.color;
  const backgroundColor = computed.backgroundColor;
  
  // Convert rgb() to hex for analysis
  const rgbToHex = (rgb: string) => {
    const match = rgb.match(/\d+/g);
    if (!match) return rgb;
    const [r, g, b] = match.map(Number);
    return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
  };
  
  const hexColor = rgbToHex(color);
  const hexBg = rgbToHex(backgroundColor);
  
  const ratio = getContrastRatio(hexColor, hexBg);
  const meetsAA = meetsContrastStandard(hexColor, hexBg, 'AA');
  
  if (!meetsAA) {
    console.warn(
      `⚠️ Contrast Issue: Element "${elementSelector}" has insufficient contrast.\n` +
      `Color: ${hexColor}, Background: ${hexBg}, Ratio: ${ratio.toFixed(2)}\n` +
      `Recommended: Use ${getAccessibleTextColor(hexBg)} for better readability.`
    );
  }
}

// React hook for contrast monitoring
export function useContrastMonitor(
  foregroundColor: string,
  backgroundColor: string,
  elementRef?: React.RefObject<HTMLElement>
): {
  ratio: number;
  meetsAA: boolean;
  meetsAAA: boolean;
  recommendedColor: string;
} {
  const ratio = getContrastRatio(foregroundColor, backgroundColor);
  const meetsAA = meetsContrastStandard(foregroundColor, backgroundColor, 'AA');
  const meetsAAA = meetsContrastStandard(foregroundColor, backgroundColor, 'AAA');
  const recommendedColor = getAccessibleTextColor(backgroundColor);
  
  // Monitor in development
  React.useEffect(() => {
    if (process.env.NODE_ENV === 'development' && !meetsAA) {
      console.warn(
        `⚠️ Contrast Issue detected:\n` +
        `Foreground: ${foregroundColor}, Background: ${backgroundColor}\n` +
        `Ratio: ${ratio.toFixed(2)} (needs ≥4.5)\n` +
        `Recommended: ${recommendedColor}`
      );
    }
  }, [foregroundColor, backgroundColor, ratio, meetsAA, recommendedColor]);
  
  return { ratio, meetsAA, meetsAAA, recommendedColor };
}
