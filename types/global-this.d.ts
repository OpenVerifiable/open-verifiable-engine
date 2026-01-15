/**
 * Global type declaration to fix @cheqd/ts-proto globalThis index signature errors
 * This allows the dependency to compile without TypeScript errors across all packages
 * 
 * The @cheqd/ts-proto library accesses globalThis.Buffer which requires
 * an index signature on the GlobalThis interface.
 */
declare global {
  interface GlobalThis {
    [key: string]: any;
  }
}

export {};





