import { expect, test, describe, vi, beforeEach } from 'vitest';
import { 
  loadSnapshot, 
  resolveContent, 
  getRoutes, 
  findRouteByPath 
} from '../snapshotLoader';

// Mock the core modules
vi.mock('@open-verifiable/core', () => ({
  parseSnapshot: vi.fn((data) => data),
  validateSnapshot: vi.fn().mockResolvedValue(undefined),
  createSnapshotValidator: vi.fn().mockReturnValue({
    validateSnapshot: vi.fn().mockResolvedValue({
      success: true,
      errors: [],
      warnings: [],
      details: {},
    }),
  }),
}));

vi.mock('@open-verifiable/mock-registry', () => ({
  MockResolver: vi.fn().mockImplementation(() => ({})),
}));

describe('snapshotLoader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('loadSnapshot', () => {
    test('loads and validates snapshot successfully', async () => {
      const snapshot = await loadSnapshot();

      expect(snapshot).toBeDefined();
      expect(snapshot.siteDid).toBe('did:cheqd:testnet:example-site');
      expect(snapshot.snapshotNumber).toBe(1);
      expect(snapshot.routes).toHaveLength(3);
      expect(snapshot.resources).toHaveLength(3);
    });

    test('throws error when snapshot validation fails', async () => {
      const { validateSnapshot } = await import('@open-verifiable/core');
      vi.mocked(validateSnapshot).mockRejectedValueOnce(new Error('Validation failed'));

      await expect(loadSnapshot()).rejects.toThrow('Validation failed');
    });
  });

  describe('resolveContent', () => {
    test('resolves content by contentRef', async () => {
      const content = await resolveContent('home-page');

      expect(content).toBeDefined();
      expect(content.schema).toBeDefined();
      expect(content.data).toBeDefined();
      expect(content.data.title).toBe('Welcome to Open Verifiable');
    });

    test('throws error when content not found', async () => {
      await expect(resolveContent('nonexistent-page')).rejects.toThrow(
        'Content not found for ref: nonexistent-page'
      );
    });
  });

  describe('getRoutes', () => {
    test('returns routes from snapshot', async () => {
      const snapshot = await loadSnapshot();
      const routes = getRoutes(snapshot);

      expect(routes).toHaveLength(3);
      expect(routes[0]).toHaveProperty('path', '/');
      expect(routes[0]).toHaveProperty('contentRef', 'home-page');
    });

    test('returns empty array when no routes', () => {
      const snapshot = { routes: null };
      const routes = getRoutes(snapshot);

      expect(routes).toEqual([]);
    });
  });

  describe('findRouteByPath', () => {
    test('finds route by exact path match', async () => {
      const snapshot = await loadSnapshot();
      const route = findRouteByPath(snapshot, '/about');

      expect(route).toBeDefined();
      expect(route?.path).toBe('/about');
      expect(route?.contentRef).toBe('about-page');
    });

    test('returns null when route not found', async () => {
      const snapshot = await loadSnapshot();
      const route = findRouteByPath(snapshot, '/nonexistent');

      expect(route).toBeNull();
    });
  });
});
