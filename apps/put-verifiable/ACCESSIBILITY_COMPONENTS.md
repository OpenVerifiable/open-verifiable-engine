# Accessibility Components Guide

This guide covers the new accessibility components that help test and fix color contrast issues, particularly useful for debugging theme problems like the sunset warm navigation drawer.

## Components Overview

### 1. AccessibilityWrapper
A comprehensive wrapper that monitors accessibility issues in real-time.

**Features:**
- Real-time contrast monitoring
- Inline warning indicators
- Detailed accessibility panel
- Auto-fix capabilities
- WCAG AA/AAA compliance testing

**Usage:**
```tsx
import { AccessibilityWrapper } from './components/AccessibilityWrapper';

<AccessibilityWrapper
  enabled={true}
  showInlineWarnings={true}
  showPanel={false}
  level="AA"
  label="Navigation Drawer"
>
  <YourComponent />
</AccessibilityWrapper>
```

### 2. AccessibilityTester
Interactive tool for testing color combinations and debugging contrast issues.

**Features:**
- Visual contrast testing
- Predefined problem scenarios
- WCAG compliance checking
- Color recommendations
- Export test results

**Usage:**
```tsx
import { AccessibilityTester } from './components/AccessibilityTester';

// Use as a standalone testing tool
<AccessibilityTester />
```

### 3. AccessibilityDemo
Demonstration component showing how to use all accessibility features.

**Usage:**
```tsx
import { AccessibilityDemo } from './components/AccessibilityDemo';

<AccessibilityDemo />
```

## Solving the Sunset Warm Theme Issue

The sunset warm theme has a navigation drawer contrast problem in dark mode. Here's how to debug and fix it:

### 1. Identify the Problem
```tsx
// Wrap the problematic navigation drawer
<AccessibilityWrapper
  enabled={true}
  showInlineWarnings={true}
  label="Sunset Warm Navigation"
  testBackgroundColor="#1e1e1e"  // Dark background
  testTextColor="#fed7aa"        // Light orange text
>
  <NavigationDrawer />
</AccessibilityWrapper>
```

### 2. Test Different Solutions
Use the AccessibilityTester with these color pairs:
- Background: `#1e1e1e` (current problem)
- Text: `#fed7aa` (current problem)
- Recommended: `#ffffff` (fix)

### 3. Apply the Fix
Update the sunset warm theme CSS:
```css
.MuiDrawer-paper[data-nav-variant='drawer'] {
  background: linear-gradient(135deg, #c2410c 0%, #be185d 100%) !important;
}

.MuiDrawer-paper[data-nav-variant='drawer'] .MuiTypography-root {
  color: #ffffff !important;
}
```

## Best Practices

### 1. Development Workflow
1. Wrap components with AccessibilityWrapper during development
2. Use showInlineWarnings for immediate feedback
3. Test with AccessibilityTester for specific scenarios
4. Apply autoFix for automatic corrections

### 2. Theme Development
1. Test all color combinations with AccessibilityTester
2. Use AccessibilityWrapper on navigation elements
3. Ensure both light and dark modes meet WCAG standards
4. Document accessibility decisions

### 3. Production Considerations
- AccessibilityWrapper only shows in development by default
- Use enabled={false} to disable monitoring in production
- Keep accessibility testing in your development workflow

## API Reference

### AccessibilityWrapper Props
```tsx
interface AccessibilityWrapperProps {
  enabled?: boolean;                    // Enable monitoring (default: dev mode)
  minContrastRatio?: number;           // Minimum ratio (default: 4.5)
  level?: 'AA' | 'AAA';               // WCAG level (default: 'AA')
  textSize?: 'normal' | 'large';      // Text size for calculations
  showInlineWarnings?: boolean;        // Show warning chips
  showPanel?: boolean;                 // Show detailed panel
  testBackgroundColor?: string;        // Override background for testing
  testTextColor?: string;              // Override text for testing
  label?: string;                      // Element label for debugging
  autoFix?: boolean;                   // Auto-apply contrast fixes
  onIssuesDetected?: (issues) => void; // Callback for issues
}
```

### Existing Utility Functions
The components build on existing contrast utilities:
- `getContrastRatio(color1, color2)`
- `meetsContrastStandard(fg, bg, level, size)`
- `getAccessibleTextColor(backgroundColor)`
- `ensureContrast(fg, bg, targetRatio)`

## Integration Examples

### With Theme System
```tsx
// Test different themes
<AccessibilityWrapper label="Sunset Warm Test">
  <ThemeProvider theme={sunsetWarmTheme}>
    <NavigationComponent />
  </ThemeProvider>
</AccessibilityWrapper>
```

### With Existing Components
```tsx
// Enhance existing components
<AccessibilityWrapper autoFix={true} label="Enhanced Card">
  <Card sx={{ backgroundColor: dynamicColor }}>
    <CardContent>
      <Typography>Auto-fixed text color</Typography>
    </CardContent>
  </Card>
</AccessibilityWrapper>
```

### Development Testing
```tsx
// Quick accessibility check
if (process.env.NODE_ENV === 'development') {
  return (
    <AccessibilityWrapper showInlineWarnings={true}>
      <YourComponent />
    </AccessibilityWrapper>
  );
}
return <YourComponent />;
```

These components provide a comprehensive solution for testing and fixing accessibility issues, particularly useful for the sunset warm theme navigation drawer problem and future theme development.
