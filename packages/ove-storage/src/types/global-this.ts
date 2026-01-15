/**
 * Type declaration to fix @cheqd/ts-proto globalThis index signature errors
 * This allows the dependency to compile without TypeScript errors
 */
declare global {
  interface GlobalThis {
    // Placeholder to avoid duplicate index signatures with lib.dom
    __cheqdCompat?: unknown;
  }
}

export {};

