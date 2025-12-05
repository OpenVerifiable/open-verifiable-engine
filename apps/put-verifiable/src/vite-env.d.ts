/// <reference types="vite/client" />

// Image and asset imports
declare module '*.png' {
  const src: string;
  export default src;
}

declare module '*.jpg' {
  const src: string;
  export default src;
}

declare module '*.jpeg' {
  const src: string;
  export default src;
}

declare module '*.gif' {
  const src: string;
  export default src;
}

declare module '*.svg' {
  const src: string;
  export default src;
}

declare module '*.webp' {
  const src: string;
  export default src;
}

// Missing external modules
declare module '@open-verifiable-did-linked-website-renderer/core' {
  export const ConfigurationManager: any;
  export const useModularTheme: any;
  export const cssVariables: any;
  export const getGlobalStyles: any;
  export const ThemeToggle: any;
  export interface NavigationConfigCredential {
    [key: string]: any;
  }
  export interface NavItem {
    [key: string]: any;
  }
  // Add other exports as needed
}

// Vite env types
interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_LOGTO_ENDPOINT?: string;
  readonly VITE_LOGTO_APP_ID?: string;
  // Add other env variables as needed
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

