/**
 * CSS Variables utility for theme customization
 * Provides helper functions for working with CSS custom properties
 */

export interface CSSVariable {
  name: string;
  value: string;
  description?: string;
}

export class CSSVariablesManager {
  private static instance: CSSVariablesManager;
  private variables: Map<string, CSSVariable> = new Map();

  static getInstance(): CSSVariablesManager {
    if (!CSSVariablesManager.instance) {
      CSSVariablesManager.instance = new CSSVariablesManager();
    }
    return CSSVariablesManager.instance;
  }

  /**
   * Set a CSS variable on the document root
   */
  setVariable(name: string, value: string, description?: string): void {
    const root = document.documentElement;
    root.style.setProperty(name, value);
    
    this.variables.set(name, {
      name,
      value,
      description,
    });
  }

  /**
   * Get a CSS variable value
   */
  getVariable(name: string): string | null {
    const root = document.documentElement;
    return getComputedStyle(root).getPropertyValue(name).trim() || null;
  }

  /**
   * Remove a CSS variable
   */
  removeVariable(name: string): void {
    const root = document.documentElement;
    root.style.removeProperty(name);
    this.variables.delete(name);
  }

  /**
   * Set multiple CSS variables at once
   */
  setVariables(variables: Record<string, string>): void {
    Object.entries(variables).forEach(([name, value]) => {
      this.setVariable(name, value);
    });
  }

  /**
   * Clear all CSS variables
   */
  clearAllVariables(): void {
    this.variables.forEach((variable) => {
      this.removeVariable(variable.name);
    });
  }

  /**
   * Get all registered variables
   */
  getAllVariables(): CSSVariable[] {
    return Array.from(this.variables.values());
  }

  /**
   * Apply theme-specific CSS variables
   */
  applyThemeVariables(themeId: string, variables: Record<string, string>): void {
    // Add theme prefix to avoid conflicts
    const prefixedVariables: Record<string, string> = {};
    
    Object.entries(variables).forEach(([name, value]) => {
      const prefixedName = `--theme-${themeId}-${name.replace('--', '')}`;
      prefixedVariables[prefixedName] = value;
    });

    this.setVariables(prefixedVariables);
  }

  /**
   * Remove theme-specific CSS variables
   */
  removeThemeVariables(themeId: string): void {
    const themePrefix = `--theme-${themeId}-`;
    
    this.variables.forEach((variable) => {
      if (variable.name.startsWith(themePrefix)) {
        this.removeVariable(variable.name);
      }
    });
  }

  /**
   * Create CSS variable declarations for a stylesheet
   */
  generateCSSDeclarations(variables: Record<string, string>): string {
    return Object.entries(variables)
      .map(([name, value]) => `  ${name}: ${value};`)
      .join('\n');
  }

  /**
   * Create a CSS rule with variables
   */
  generateCSSRule(selector: string, variables: Record<string, string>): string {
    const declarations = this.generateCSSDeclarations(variables);
    return `${selector} {\n${declarations}\n}`;
  }

  /**
   * Get computed CSS variable value with fallback
   */
  getVariableWithFallback(name: string, fallback: string): string {
    const value = this.getVariable(name);
    return value || fallback;
  }

  /**
   * Subscribe to CSS variable changes
   */
  subscribeToVariable(name: string, callback: (value: string) => void): () => void {
    const observer = new MutationObserver(() => {
      const value = this.getVariable(name);
      if (value) {
        callback(value);
      }
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['style'],
    });

    return () => observer.disconnect();
  }
}

// Default CSS variables for common theme properties
export const DEFAULT_CSS_VARIABLES: Record<string, string> = {
  '--app-header-height': '64px',
  '--app-sidebar-width': '240px',
  '--app-border-radius': '8px',
  '--app-shadow': '0 2px 8px rgba(0,0,0,0.1)',
  '--app-transition': 'all 0.2s ease',
  '--app-spacing-xs': '4px',
  '--app-spacing-sm': '8px',
  '--app-spacing-md': '16px',
  '--app-spacing-lg': '24px',
  '--app-spacing-xl': '32px',
};

// Theme-specific CSS variable prefixes
export const THEME_CSS_PREFIXES = {
  LIGHT: '--theme-light',
  DARK: '--theme-dark',
  CUSTOM: '--theme-custom',
} as const;

// Utility functions for common CSS variable operations
export const cssVariables = {
  /**
   * Set app-wide CSS variables
   */
  setAppVariables: (variables: Record<string, string>) => {
    const manager = CSSVariablesManager.getInstance();
    manager.setVariables(variables);
  },

  /**
   * Get app-wide CSS variable
   */
  getAppVariable: (name: string, fallback?: string) => {
    const manager = CSSVariablesManager.getInstance();
    return fallback ? manager.getVariableWithFallback(name, fallback) : manager.getVariable(name);
  },

  /**
   * Apply theme variables
   */
  applyTheme: (themeId: string, variables: Record<string, string>) => {
    const manager = CSSVariablesManager.getInstance();
    manager.applyThemeVariables(themeId, variables);
  },

  /**
   * Remove theme variables
   */
  removeTheme: (themeId: string) => {
    const manager = CSSVariablesManager.getInstance();
    manager.removeThemeVariables(themeId);
  },

  /**
   * Clear all variables
   */
  clearAll: () => {
    const manager = CSSVariablesManager.getInstance();
    manager.clearAllVariables();
  },
};

export default CSSVariablesManager;
