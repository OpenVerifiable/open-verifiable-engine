# Enhanced Theme System with DLR Support

This document outlines the comprehensive theme system implementation that maximizes theme usage and allows users to easily customize the app with custom CSS, while supporting theme storage as DLRs (Decentralized Linked Resources) in the mock registry.

## Overview

The enhanced theme system provides:
- **DLR Integration**: Themes can be stored and loaded from Decentralized Linked Resources
- **CSS Variables Support**: Advanced customization through CSS custom properties
- **Dynamic Theme Loading**: Load themes at runtime from various sources
- **Custom CSS Support**: Allow users to inject custom CSS for advanced styling
- **Theme Management**: Comprehensive theme selection and management interface

## Architecture

### Core Components

1. **Theme Schema** (`Theme@1.0.schema.json`)
   - Comprehensive JSON schema for theme configuration
   - Supports Material-UI theme properties
   - Includes CSS variables and custom CSS support
   - Defines theme metadata (author, version, tags, etc.)

2. **Theme Loader** (`themeLoader.ts`)
   - Loads themes from DLR URIs
   - Converts theme configurations to Material-UI themes
   - Manages CSS variables and custom CSS application
   - Provides theme search and filtering capabilities

3. **Enhanced Theme Context** (`ThemeContext.tsx`)
   - Manages current theme state
   - Provides theme switching functionality
   - Integrates with theme loader for DLR support
   - Handles theme persistence in localStorage

4. **CSS Variables Manager** (`cssVariables.ts`)
   - Manages CSS custom properties
   - Provides utilities for theme-specific variables
   - Supports dynamic variable updates
   - Enables advanced customization

### UI Components

1. **Theme Selector** (`ThemeSelector.tsx`)
   - Visual theme selection interface
   - Theme preview with color swatches
   - DLR theme loading capability
   - Theme metadata display

2. **Enhanced Theme Toggle** (`ThemeToggle.tsx`)
   - Light/dark mode switching
   - Access to theme settings
   - Current theme display

3. **Theme Demo** (`ThemeDemo.tsx`)
   - Comprehensive theme system demonstration
   - Custom CSS editor
   - CSS variables display
   - Theme preview components

## DLR Integration

### Theme Storage Format

Themes are stored as Verifiable Credentials in the mock registry with the following structure:

```json
{
  "@context": ["https://www.w3.org/2018/credentials/v1", "https://schema.org"],
  "type": ["VerifiableCredential", "ThemeCredential"],
  "issuer": {
    "id": "did:cheqd:testnet:theme-registry",
    "name": "Theme Registry"
  },
  "credentialSubject": {
    "id": "did:cheqd:testnet:theme-registry#theme-id",
    "type": "Theme",
    "theme": {
      "id": "theme-id",
      "name": "Theme Name",
      "description": "Theme description",
      "materialUI": { /* Material-UI theme config */ },
      "cssVariables": { /* CSS custom properties */ },
      "css": "/* Custom CSS rules */"
    }
  }
}
```

### Available Themes

1. **Default Light Theme** (`theme-default-light.vc.json`)
   - Clean, modern light theme with blue primary colors
   - Standard Material-UI components styling
   - Basic CSS variables for app layout

2. **Corporate Blue Theme** (`theme-corporate-blue.vc.json`)
   - Professional corporate theme with deep blue colors
   - Inter font family for modern typography
   - Enhanced shadows and hover effects
   - Corporate-specific CSS variables

3. **Dark Modern Theme** (`theme-dark-modern.vc.json`)
   - Sleek dark theme with purple accents
   - JetBrains Mono font for code-like appearance
   - Glow effects and animations
   - Advanced CSS with gradients and transitions

## Usage

### Loading Themes from DLR

```typescript
import { useTheme } from '../contexts/ThemeContext';

const { loadThemeFromDLR } = useTheme();

// Load a theme from DLR
await loadThemeFromDLR('did:cheqd:testnet:theme-registry#corporate-blue');
```

### Using CSS Variables

```typescript
import { cssVariables } from '../utils/cssVariables';

// Get CSS variable with fallback
const headerHeight = cssVariables.getAppVariable('--app-header-height', '64px');

// Set custom CSS variables
cssVariables.setAppVariables({
  '--custom-primary': '#ff0000',
  '--custom-spacing': '16px'
});
```

### Custom CSS Application

```typescript
// Apply custom CSS to the document
const customCSS = `
.custom-element {
  background: var(--app-primary-color);
  border-radius: var(--app-border-radius);
  transition: var(--app-transition);
}
`;

// Apply via theme loader
themeLoader.applyCustomCSS(themeConfig);
```

## CSS Variables

The system provides a comprehensive set of CSS variables for customization:

### Layout Variables
- `--app-header-height`: Header height (default: 64px)
- `--app-sidebar-width`: Sidebar width (default: 240px)
- `--app-border-radius`: Default border radius (default: 8px)
- `--app-shadow`: Default shadow (default: 0 2px 8px rgba(0,0,0,0.1))
- `--app-transition`: Default transition (default: all 0.2s ease)

### Spacing Variables
- `--app-spacing-xs`: Extra small spacing (4px)
- `--app-spacing-sm`: Small spacing (8px)
- `--app-spacing-md`: Medium spacing (16px)
- `--app-spacing-lg`: Large spacing (24px)
- `--app-spacing-xl`: Extra large spacing (32px)

### Theme-Specific Variables
Each theme can define its own CSS variables with the prefix `--theme-{theme-id}-`:
- `--theme-corporate-primary`: Corporate theme primary color
- `--theme-dark-glow`: Dark theme glow effect
- `--theme-custom-accent`: Custom theme accent color

## Benefits

1. **Easy Customization**: Users can easily customize the app through theme selection and custom CSS
2. **DLR Integration**: Themes can be stored and distributed through decentralized networks
3. **Performance**: CSS variables provide efficient runtime customization
4. **Extensibility**: New themes can be added without code changes
5. **Consistency**: Centralized theme management ensures consistent styling
6. **Accessibility**: Support for light/dark modes and custom accessibility themes

## Future Enhancements

1. **Theme Editor**: Visual theme creation and editing interface
2. **Theme Sharing**: Export/import themes as DLRs
3. **Theme Marketplace**: Centralized theme distribution platform
4. **Advanced Animations**: Theme-specific animation configurations
5. **Responsive Themes**: Different themes for different screen sizes
6. **User Preferences**: Per-user theme preferences and customizations

## Files Created/Modified

### New Files
- `packages/mock-registry/src/data/Theme@1.0.schema.json` - Theme schema
- `packages/mock-registry/src/data/Theme.ui@1.0.json` - Theme UI schema
- `packages/mock-registry/src/data/theme-default-light.vc.json` - Default light theme
- `packages/mock-registry/src/data/theme-corporate-blue.vc.json` - Corporate blue theme
- `packages/mock-registry/src/data/theme-dark-modern.vc.json` - Dark modern theme
- `packages/webapp/src/utils/themeLoader.ts` - Theme loading utility
- `packages/webapp/src/utils/cssVariables.ts` - CSS variables manager
- `packages/webapp/src/components/ThemeSelector.tsx` - Theme selection component
- `packages/webapp/src/components/ThemeDemo.tsx` - Theme demonstration component

### Modified Files
- `packages/mock-registry/src/index.ts` - Added theme data to mock resolver
- `packages/webapp/src/contexts/ThemeContext.tsx` - Enhanced with DLR support
- `packages/webapp/src/components/ThemeToggle.tsx` - Added theme selector access
- `packages/webapp/src/components/Header.tsx` - Added CSS variables usage
- `packages/webapp/src/main.tsx` - Integrated mock resolver with theme data

This implementation provides a robust, extensible theme system that maximizes customization capabilities while maintaining clean architecture and DLR integration.
