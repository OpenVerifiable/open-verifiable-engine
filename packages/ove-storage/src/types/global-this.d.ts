/**
 * Type declaration to fix @cheqd/ts-proto globalThis index signature errors
 * This allows the dependency to compile without TypeScript errors
 */
declare global {
  interface GlobalThis {
    [key: string]: unknown;
  }
}

export {};


