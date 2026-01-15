import { expect, afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

// Global mock for survey-core Model class
// This fixes the "is not a constructor" error in component tests
// Individual test files can override this mock if they need custom behavior
vi.mock('survey-core', () => {
  const createMockSurveyModelInstance = () => {
    return {
      onComplete: {
        add: vi.fn(),
      },
      clear: vi.fn(),
      data: {} as Record<string, unknown>,
    };
  };

  class Model {
    constructor(public json: unknown) {
      return createMockSurveyModelInstance();
    }
  }
  return { Model };
});

// Global mock for survey-react-ui Survey component
vi.mock('survey-react-ui', () => ({
  Survey: vi.fn(() => <div data-testid="survey">Survey Component</div>),
}));

// Cleanup after each test
afterEach(() => {
  cleanup();
});

// Mock window.matchMedia
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// Mock ResizeObserver
global.ResizeObserver = class ResizeObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
} as typeof ResizeObserver;

// Setup crypto.subtle for Web Crypto API tests
// Use Node.js crypto as polyfill for jsdom
import { webcrypto } from 'node:crypto';
if (!global.crypto) {
  global.crypto = webcrypto as unknown as Crypto;
}

// Mock Worker API for C2PA SDK (uses Web Workers for WASM processing)
if (typeof global.Worker === 'undefined') {
  global.Worker = class Worker {
    constructor(public scriptURL: string | URL) {}
    postMessage = vi.fn();
    terminate = vi.fn();
    addEventListener = vi.fn();
    removeEventListener = vi.fn();
    onmessage = null;
    onerror = null;
    onmessageerror = null;
  } as typeof Worker;
}

// Mock IndexedDB for DIDComm SDK tests
if (typeof global.indexedDB === 'undefined') {
  // Create a minimal IndexedDB mock
  const mockIDBRequest = {
    result: null,
    error: null,
    onsuccess: null,
    onerror: null,
    readyState: 'done' as IDBRequestReadyState,
    source: null,
    transaction: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  };

  const mockIDBTransaction = {
    objectStoreNames: [] as DOMStringList,
    mode: 'readonly' as IDBTransactionMode,
    db: null as IDBDatabase | null,
    error: null,
    onabort: null,
    oncomplete: null,
    onerror: null,
    abort: vi.fn(),
    objectStore: vi.fn(() => ({
      add: vi.fn(() => mockIDBRequest),
      put: vi.fn(() => mockIDBRequest),
      get: vi.fn(() => mockIDBRequest),
      delete: vi.fn(() => mockIDBRequest),
      clear: vi.fn(() => mockIDBRequest),
      count: vi.fn(() => mockIDBRequest),
      openCursor: vi.fn(() => mockIDBRequest),
      index: vi.fn(() => ({
        get: vi.fn(() => mockIDBRequest),
        getAll: vi.fn(() => mockIDBRequest),
        openCursor: vi.fn(() => mockIDBRequest),
      })),
    })),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  };

  const mockIDBDatabase = {
    name: 'test-db',
    version: 1,
    objectStoreNames: [] as DOMStringList,
    onabort: null,
    onclose: null,
    onerror: null,
    onversionchange: null,
    close: vi.fn(),
    createObjectStore: vi.fn(() => ({
      add: vi.fn(() => mockIDBRequest),
      put: vi.fn(() => mockIDBRequest),
      get: vi.fn(() => mockIDBRequest),
      delete: vi.fn(() => mockIDBRequest),
      clear: vi.fn(() => mockIDBRequest),
      count: vi.fn(() => mockIDBRequest),
      openCursor: vi.fn(() => mockIDBRequest),
      createIndex: vi.fn(() => ({
        name: '',
        keyPath: null,
        multiEntry: false,
        unique: false,
      })),
    })),
    deleteObjectStore: vi.fn(),
    transaction: vi.fn(() => mockIDBTransaction),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  };

  const mockOpenRequest = {
    ...mockIDBRequest,
    result: mockIDBDatabase,
    onupgradeneeded: null,
    onblocked: null,
  };

  global.indexedDB = {
    open: vi.fn(() => {
      // Simulate successful open
      setTimeout(() => {
        if (mockOpenRequest.onsuccess) {
          mockOpenRequest.onsuccess({} as Event);
        }
      }, 0);
      return mockOpenRequest as IDBOpenDBRequest;
    }),
    deleteDatabase: vi.fn(() => mockIDBRequest as IDBOpenDBRequest),
    cmp: vi.fn(() => 0),
  } as typeof indexedDB;
}

