/**
 * Test setup file for vitest
 * Provides polyfills and global configurations needed for tests
 */

// Polyfill localStorage for MSW in Node.js environment
// Must be initialized before MSW imports
const localStoragePolyfill: Storage = {
  _store: {} as Record<string, string>,
  getItem: function(key: string) {
    return this._store[key] || null;
  },
  setItem: function(key: string, value: string) {
    this._store[key] = value;
  },
  removeItem: function(key: string) {
    delete this._store[key];
  },
  clear: function() {
    this._store = {};
  },
  get length() {
    return Object.keys(this._store).length;
  },
  key: function(index: number) {
    const keys = Object.keys(this._store);
    return keys[index] || null;
  },
};

// Set up localStorage before any MSW imports
if (typeof globalThis.localStorage === 'undefined') {
  Object.defineProperty(globalThis, 'localStorage', {
    value: localStoragePolyfill,
    writable: true,
    configurable: true,
  });
} else {
  // If it exists but doesn't work, replace it
  try {
    globalThis.localStorage.getItem('test');
  } catch {
    Object.defineProperty(globalThis, 'localStorage', {
      value: localStoragePolyfill,
      writable: true,
      configurable: true,
    });
  }
}

