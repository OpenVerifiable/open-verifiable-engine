/// <reference types="node" />

/**
 * Type declaration to fix @cheqd/ts-proto globalThis index signature errors
 * This allows the dependency to compile without TypeScript errors
 * 
 * The @cheqd/ts-proto library accesses globalThis.Buffer which requires
 * an index signature on the GlobalThis interface.
 * 
 * This augmentation extends the GlobalThis interface to include an index signature,
 * allowing dynamic property access like globalThis.Buffer.
 */
declare global {
  interface GlobalThis {
    [key: string]: unknown;
  }
}

export {};

