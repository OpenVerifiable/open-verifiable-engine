/**
 * Snapshot types and validation interfaces per REG-0002
 * Site Snapshot Manifest & Verification
 */

export interface SnapshotResourceEntry {
  id: string; // logical id
  ref: string; // URL or DLR URI
  hash?: string; // sha256-hex
  sri?: string; // integrity string for web assets
  mediaType?: string;
  bytes?: number;
}

export interface SnapshotRouteEntry {
  path: string;
  type: string; // schema key
  contentRef: string; // id of resources[]
  vcRef?: string; // optional per-page VC
}

export interface Snapshot {
  snapshotId: string;
  snapshotNumber: number;
  issued: string; // RFC3339
  expires?: string;
  siteDid: string;
  statusListRef?: string; // DLR id/URI
  resources: SnapshotResourceEntry[];
  schemas: Record<string, { ref: string; version: string; hash?: string }>;
  routes: SnapshotRouteEntry[];
  plugins?: { allowed: boolean; entries?: { codeRef: string; hash: string }[] };
  meta?: Record<string, unknown>;
  proof?: unknown; // VP proof
}

export interface SnapshotValidation {
  parse: (json: unknown) => Snapshot;
  validate: (snapshot: Snapshot) => Promise<void>; // schema + invariants
  verifyProof: (snapshot: Snapshot, did: string) => Promise<boolean>;
  checkStatus: (statusListRef: string | undefined, id: string) => Promise<"active" | "revoked">;
  verifyHashes: (snapshot: Snapshot) => Promise<boolean>;
  isMonotonic: (incoming: number, lastSeen: number) => boolean;
}

/**
 * Parse JSON into Snapshot with basic validation
 */
export function parseSnapshot(json: unknown): Snapshot {
  if (!json || typeof json !== 'object') {
    throw new Error('Snapshot must be an object');
  }

  const obj = json as Record<string, unknown>;

  // Required fields validation
  const requiredFields = ['snapshotId', 'snapshotNumber', 'issued', 'siteDid', 'resources', 'schemas', 'routes'];
  for (const field of requiredFields) {
    if (!(field in obj)) {
      throw new Error(`Missing required field: ${field}`);
    }
  }

  // Type validation
  if (typeof obj.snapshotId !== 'string') {
    throw new Error('snapshotId must be a string');
  }
  if (typeof obj.snapshotNumber !== 'number' || !Number.isInteger(obj.snapshotNumber)) {
    throw new Error('snapshotNumber must be an integer');
  }
  if (typeof obj.issued !== 'string') {
    throw new Error('issued must be a string (RFC3339)');
  }
  if (typeof obj.siteDid !== 'string') {
    throw new Error('siteDid must be a string');
  }
  if (!Array.isArray(obj.resources)) {
    throw new Error('resources must be an array');
  }
  if (!Array.isArray(obj.routes)) {
    throw new Error('routes must be an array');
  }
  if (typeof obj.schemas !== 'object' || obj.schemas === null) {
    throw new Error('schemas must be an object');
  }

  // Validate resources array
  const resources = obj.resources as unknown[];
  for (let i = 0; i < resources.length; i++) {
    const resource = resources[i];
    if (!resource || typeof resource !== 'object') {
      throw new Error(`Resource at index ${i} must be an object`);
    }
    const res = resource as Record<string, unknown>;
    if (typeof res.id !== 'string') {
      throw new Error(`Resource at index ${i} missing required 'id' field`);
    }
    if (typeof res.ref !== 'string') {
      throw new Error(`Resource at index ${i} missing required 'ref' field`);
    }
  }

  // Validate routes array
  const routes = obj.routes as unknown[];
  for (let i = 0; i < routes.length; i++) {
    const route = routes[i];
    if (!route || typeof route !== 'object') {
      throw new Error(`Route at index ${i} must be an object`);
    }
    const rt = route as Record<string, unknown>;
    if (typeof rt.path !== 'string') {
      throw new Error(`Route at index ${i} missing required 'path' field`);
    }
    if (typeof rt.type !== 'string') {
      throw new Error(`Route at index ${i} missing required 'type' field`);
    }
    if (typeof rt.contentRef !== 'string') {
      throw new Error(`Route at index ${i} missing required 'contentRef' field`);
    }
  }

  return obj as unknown as Snapshot;
}

/**
 * Validate snapshot invariants and cross-references
 */
export async function validateSnapshot(snapshot: Snapshot): Promise<void> {
  // Validate RFC3339 date format
  const issuedDate = new Date(snapshot.issued);
  if (isNaN(issuedDate.getTime())) {
    throw new Error('Invalid RFC3339 date format for issued field');
  }

  // Validate expires if present
  if (snapshot.expires) {
    const expiresDate = new Date(snapshot.expires);
    if (isNaN(expiresDate.getTime())) {
      throw new Error('Invalid RFC3339 date format for expires field');
    }
    if (expiresDate <= issuedDate) {
      throw new Error('expires must be after issued date');
    }
  }

  // Validate snapshotNumber is positive
  if (snapshot.snapshotNumber <= 0) {
    throw new Error('snapshotNumber must be positive');
  }

  // Validate DID format (basic check)
  if (!snapshot.siteDid.startsWith('did:')) {
    throw new Error('siteDid must be a valid DID');
  }

  // Cross-reference validation: routes[].contentRef must match resources[].id
  const resourceIds = new Set(snapshot.resources.map(r => r.id));
  for (const route of snapshot.routes) {
    if (!resourceIds.has(route.contentRef)) {
      throw new Error(`Route '${route.path}' references non-existent resource '${route.contentRef}'`);
    }
  }

  // Cross-reference validation: routes[].type must exist in schemas
  const schemaKeys = Object.keys(snapshot.schemas);
  for (const route of snapshot.routes) {
    if (!schemaKeys.includes(route.type)) {
      throw new Error(`Route '${route.path}' references non-existent schema type '${route.type}'`);
    }
  }

  // Validate plugins configuration
  if (snapshot.plugins) {
    if (typeof snapshot.plugins.allowed !== 'boolean') {
      throw new Error('plugins.allowed must be a boolean');
    }
    
    // For MVP, plugins must be disabled
    if (snapshot.plugins.allowed) {
      throw new Error('plugins.allowed must be false for MVP (per REG-0002)');
    }
  }

  // Validate that every resource has either hash or sri (or both)
  for (const resource of snapshot.resources) {
    if (!resource.hash && !resource.sri) {
      throw new Error(`Resource '${resource.id}' must have either hash or sri (or both)`);
    }
  }
}

/**
 * Check if incoming snapshot number is monotonic (prevents rollbacks)
 */
export function isMonotonic(incoming: number, lastSeen: number): boolean {
  return incoming > lastSeen;
}

/**
 * Basic DID format validation
 */
export function isValidDid(did: string): boolean {
  return typeof did === 'string' && did.startsWith('did:') && did.length > 4;
}
