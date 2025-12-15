import type { CheqdStudioClient } from '@ove/studio-client';
import { v4 as uuidv4 } from 'uuid';

export type RegistryType = 
  | 'issuer' 
  | 'key' 
  | 'schema' 
  | 'content' 
  | 'plugin' 
  | 'app' 
  | 'engine' 
  | 'api' 
  | 'rights';

export type RegistryStatus = 'active' | 'revoked' | 'archived';
export type EntryStatus = 'active' | 'revoked' | 'pending';

export interface Registry {
  id: string; // Resource ID from Cheqd
  ownerDid: string;
  type: RegistryType;
  name: string;
  governanceFrameworkId?: string;
  metadata?: Record<string, unknown>;
  status: RegistryStatus;
  createdAt: Date;
  updatedAt: Date;
  entries: RegistryEntry[]; // All entries stored in the registry DLR
}

export interface RegistryEntry {
  id: string;
  registryId: string;
  subjectDid: string;
  metadata?: Record<string, unknown>;
  status: EntryStatus;
  addedByDid?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateRegistryOptions {
  ownerDid: string;
  type: RegistryType;
  name: string;
  governanceFrameworkId?: string;
  metadata?: Record<string, unknown>;
}

export interface AddEntryOptions {
  registryId: string;
  subjectDid: string;
  metadata?: Record<string, unknown>;
  addedByDid?: string;
  status?: EntryStatus;
}

/**
 * Registry data structure stored on Cheqd as DLR
 */
interface RegistryData {
  id: string;
  ownerDid: string;
  type: RegistryType;
  name: string;
  governanceFrameworkId?: string;
  metadata?: Record<string, unknown>;
  status: RegistryStatus;
  createdAt: string;
  updatedAt: string;
  entries: RegistryEntryData[];
}

interface RegistryEntryData {
  id: string;
  subjectDid: string;
  metadata?: Record<string, unknown>;
  status: EntryStatus;
  addedByDid?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * RegistryService - Manages user-defined and system governance registries
 * 
 * Stores registries as DID-Linked Resources (DLRs) on Cheqd blockchain.
 * Each registry is stored as a single DLR on the owner's DID, containing
 * all registry metadata and entries.
 */
export class RegistryService {
  private readonly resourceType = 'TrustRegistry';
  private readonly resolverUrl: string;

  constructor(
    private studioClient: CheqdStudioClient,
    resolverUrl?: string
  ) {
    this.resolverUrl = resolverUrl || process.env.CHEQD_RESOLVER_URL || 'https://resolver.cheqd.net/1.0/identifiers';
  }

  /**
   * Generate a unique registry resource name
   */
  private getRegistryResourceName(type: RegistryType, name: string): string {
    // Sanitize name for resource name (max 64 chars, alphanumeric + hyphens)
    const sanitized = name.toLowerCase().replace(/[^a-z0-9-]/g, '-').substring(0, 40);
    return `registry-${type}-${sanitized}`;
  }

  /**
   * Extract network from DID
   */
  private getNetworkFromDid(did: string): string {
    const parts = did.split(':');
    if (parts.length >= 3 && parts[0] === 'did' && parts[1] === 'cheqd') {
      return parts[2] || 'testnet';
    }
    return 'testnet';
  }

  /**
   * Load registry data from Cheqd DLR
   */
  private async loadRegistryData(ownerDid: string, resourceName: string): Promise<RegistryData | null> {
    try {
      // Search for the resource by name and type
      const searchResult = await this.studioClient.getResourceByNameAndType(
        ownerDid,
        resourceName,
        this.resourceType
      );

      if (!searchResult.resources || searchResult.resources.length === 0) {
        return null;
      }

      // Get the most recent version
      const resource = searchResult.resources[0];
      
      // Decode the data
      if (!resource.data) {
        return null;
      }

      const decodedData = Buffer.from(resource.data, 'base64').toString('utf-8');
      return JSON.parse(decodedData) as RegistryData;
    } catch (error) {
      console.error(`Failed to load registry from Cheqd: ${error}`);
      return null;
    }
  }

  /**
   * Save registry data to Cheqd DLR
   */
  private async saveRegistryData(registryData: RegistryData, ownerDid: string): Promise<string> {
    const resourceName = this.getRegistryResourceName(registryData.type, registryData.name);
    const network = this.getNetworkFromDid(ownerDid);

    // Encode registry data as base64
    const dataJson = JSON.stringify(registryData);
    const dataBase64 = Buffer.from(dataJson).toString('base64');

    // Create or update the resource
    const resource = await this.studioClient.createResource(ownerDid, {
      data: dataBase64,
      encoding: 'base64',
      name: resourceName,
      type: this.resourceType,
      version: registryData.id, // Use registry ID as version
      network
    });

    return resource.resourceId;
  }

  /**
   * Create a new registry
   */
  async createRegistry(options: CreateRegistryOptions): Promise<Registry> {
    const registryId = uuidv4();
    const now = new Date();

    const registryData: RegistryData = {
      id: registryId,
      ownerDid: options.ownerDid,
      type: options.type,
      name: options.name,
      governanceFrameworkId: options.governanceFrameworkId,
      metadata: options.metadata,
      status: 'active',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      entries: []
    };

    // Save to Cheqd
    const resourceId = await this.saveRegistryData(registryData, options.ownerDid);

    return {
      id: resourceId,
      ownerDid: options.ownerDid,
      type: options.type,
      name: options.name,
      governanceFrameworkId: options.governanceFrameworkId,
      metadata: options.metadata,
      status: 'active',
      createdAt: now,
      updatedAt: now,
      entries: []
    };
  }

  /**
   * Get a registry by ID (resource ID)
   */
  async getRegistry(id: string): Promise<Registry | null> {
    // To get a registry by ID, we need to search across all DIDs
    // This is a limitation - we'd need to know the owner DID or search
    // For now, we'll need to pass ownerDid or search by type
    // This method signature may need to change
    throw new Error('getRegistry by ID requires ownerDid. Use getRegistryByOwnerAndId instead.');
  }

  /**
   * Get registry by owner DID and resource ID
   */
  async getRegistryByOwnerAndId(ownerDid: string, resourceId: string): Promise<Registry | null> {
    try {
      const searchResult = await this.studioClient.getResource(ownerDid, resourceId);
      
      if (!searchResult.resources || searchResult.resources.length === 0) {
        return null;
      }

      const resource = searchResult.resources[0];
      if (!resource.data) {
        return null;
      }

      const decodedData = Buffer.from(resource.data, 'base64').toString('utf-8');
      const registryData = JSON.parse(decodedData) as RegistryData;

      return this.registryDataToRegistry(registryData, resourceId);
    } catch (error) {
      console.error(`Failed to get registry: ${error}`);
      return null;
    }
  }

  /**
   * Get registries by owner DID
   */
  async getRegistriesByOwner(ownerDid: string, type?: RegistryType): Promise<Registry[]> {
    try {
      // Search for all registry resources for this DID
      const searchParams: Record<string, unknown> = { resourceType: this.resourceType };
      const searchResult = await this.studioClient.searchResources(ownerDid, searchParams);

      if (!searchResult.resources || searchResult.resources.length === 0) {
        return [];
      }

      const registries: Registry[] = [];

      for (const resource of searchResult.resources) {
        try {
          if (!resource.data) continue;

          const decodedData = Buffer.from(resource.data, 'base64').toString('utf-8');
          const registryData = JSON.parse(decodedData) as RegistryData;

          // Filter by type if specified
          if (type && registryData.type !== type) {
            continue;
          }

          registries.push(this.registryDataToRegistry(registryData, resource.resourceId));
        } catch (error) {
          console.error(`Failed to parse registry resource ${resource.resourceId}: ${error}`);
        }
      }

      // Sort by created date (newest first)
      return registries.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    } catch (error) {
      console.error(`Failed to get registries by owner: ${error}`);
      return [];
    }
  }

  /**
   * Get registries by type (for system registries)
   * Note: This requires searching across multiple DIDs, which is expensive.
   * Consider caching or using a registry index.
   */
  async getRegistriesByType(type: RegistryType): Promise<Registry[]> {
    // This is challenging without a central index
    // For now, we'll return empty array and suggest using getRegistriesByOwner
    // In production, you might want to maintain an index or use a different approach
    console.warn('getRegistriesByType is not efficient without an index. Consider using getRegistriesByOwner instead.');
    return [];
  }

  /**
   * Update a registry
   */
  async updateRegistry(
    ownerDid: string,
    resourceId: string,
    updates: Partial<Pick<Registry, 'name' | 'governanceFrameworkId' | 'metadata' | 'status'>>
  ): Promise<Registry | null> {
    const registry = await this.getRegistryByOwnerAndId(ownerDid, resourceId);
    if (!registry) {
      return null;
    }

    // Apply updates
    if (updates.name !== undefined) {
      registry.name = updates.name;
    }
    if (updates.governanceFrameworkId !== undefined) {
      registry.governanceFrameworkId = updates.governanceFrameworkId;
    }
    if (updates.metadata !== undefined) {
      registry.metadata = updates.metadata;
    }
    if (updates.status !== undefined) {
      registry.status = updates.status;
    }
    registry.updatedAt = new Date();

    // Convert back to registry data format
    const registryData = this.registryToRegistryData(registry);

    // Save updated registry
    await this.saveRegistryData(registryData, ownerDid);

    return registry;
  }

  /**
   * Add an entry to a registry
   */
  async addEntry(options: AddEntryOptions): Promise<RegistryEntry> {
    // We need ownerDid to load the registry
    // This is a limitation of the current interface
    // For now, we'll need to find the registry first
    throw new Error('addEntry requires ownerDid. Use addEntryToRegistry instead.');
  }

  /**
   * Add entry to registry (with owner DID)
   */
  async addEntryToRegistry(
    ownerDid: string,
    resourceId: string,
    options: Omit<AddEntryOptions, 'registryId'>
  ): Promise<RegistryEntry> {
    const registry = await this.getRegistryByOwnerAndId(ownerDid, resourceId);
    if (!registry) {
      throw new Error(`Registry not found: ${resourceId}`);
    }

    const now = new Date();
    const entryId = uuidv4();

    // Check if entry already exists
    const existingIndex = registry.entries.findIndex(
      e => e.subjectDid === options.subjectDid
    );

    const entry: RegistryEntry = {
      id: entryId,
      registryId: resourceId,
      subjectDid: options.subjectDid,
      metadata: options.metadata,
      status: options.status || 'active',
      addedByDid: options.addedByDid,
      createdAt: existingIndex >= 0 ? registry.entries[existingIndex].createdAt : now,
      updatedAt: now
    };

    if (existingIndex >= 0) {
      // Update existing entry
      registry.entries[existingIndex] = entry;
    } else {
      // Add new entry
      registry.entries.push(entry);
    }

    registry.updatedAt = new Date();

    // Save updated registry
    const registryData = this.registryToRegistryData(registry);
    await this.saveRegistryData(registryData, ownerDid);

    return entry;
  }

  /**
   * Get entries in a registry
   */
  async getEntries(ownerDid: string, resourceId: string, status?: EntryStatus): Promise<RegistryEntry[]> {
    const registry = await this.getRegistryByOwnerAndId(ownerDid, resourceId);
    if (!registry) {
      return [];
    }

    let entries = registry.entries;

    if (status) {
      entries = entries.filter(e => e.status === status);
    }

    // Sort by created date (newest first)
    return entries.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  /**
   * Get entry by subject DID in a registry
   */
  async getEntry(ownerDid: string, resourceId: string, subjectDid: string): Promise<RegistryEntry | null> {
    const registry = await this.getRegistryByOwnerAndId(ownerDid, resourceId);
    if (!registry) {
      return null;
    }

    return registry.entries.find(e => e.subjectDid === subjectDid) || null;
  }

  /**
   * Check if a subject exists in any registry of a given type
   */
  async isSubjectInRegistry(
    ownerDid: string,
    registryType: RegistryType,
    subjectDid: string
  ): Promise<boolean> {
    const registries = await this.getRegistriesByOwner(ownerDid, registryType);
    
    for (const registry of registries) {
      if (registry.status !== 'active') continue;
      
      const entry = registry.entries.find(
        e => e.subjectDid === subjectDid && e.status === 'active'
      );
      
      if (entry) {
        return true;
      }
    }

    return false;
  }

  /**
   * Revoke an entry
   */
  async revokeEntry(ownerDid: string, resourceId: string, subjectDid: string): Promise<boolean> {
    const registry = await this.getRegistryByOwnerAndId(ownerDid, resourceId);
    if (!registry) {
      return false;
    }

    const entry = registry.entries.find(e => e.subjectDid === subjectDid);
    if (!entry) {
      return false;
    }

    entry.status = 'revoked';
    entry.updatedAt = new Date();
    registry.updatedAt = new Date();

    // Save updated registry
    const registryData = this.registryToRegistryData(registry);
    await this.saveRegistryData(registryData, ownerDid);

    return true;
  }

  /**
   * Delete a registry
   * Note: Cheqd DLRs are immutable, so we mark as archived
   */
  async deleteRegistry(ownerDid: string, resourceId: string): Promise<boolean> {
    const registry = await this.getRegistryByOwnerAndId(ownerDid, resourceId);
    if (!registry) {
      return false;
    }

    // Mark as archived (can't actually delete on Cheqd)
    registry.status = 'archived';
    registry.updatedAt = new Date();

    const registryData = this.registryToRegistryData(registry);
    await this.saveRegistryData(registryData, ownerDid);

    return true;
  }

  /**
   * Convert RegistryData to Registry
   */
  private registryDataToRegistry(data: RegistryData, resourceId: string): Registry {
    return {
      id: resourceId,
      ownerDid: data.ownerDid,
      type: data.type,
      name: data.name,
      governanceFrameworkId: data.governanceFrameworkId,
      metadata: data.metadata,
      status: data.status,
      createdAt: new Date(data.createdAt),
      updatedAt: new Date(data.updatedAt),
      entries: data.entries.map(e => ({
        id: e.id,
        registryId: resourceId,
        subjectDid: e.subjectDid,
        metadata: e.metadata,
        status: e.status,
        addedByDid: e.addedByDid,
        createdAt: new Date(e.createdAt),
        updatedAt: new Date(e.updatedAt)
      }))
    };
  }

  /**
   * Convert Registry to RegistryData
   */
  private registryToRegistryData(registry: Registry): RegistryData {
    return {
      id: registry.id,
      ownerDid: registry.ownerDid,
      type: registry.type,
      name: registry.name,
      governanceFrameworkId: registry.governanceFrameworkId,
      metadata: registry.metadata,
      status: registry.status,
      createdAt: registry.createdAt.toISOString(),
      updatedAt: registry.updatedAt.toISOString(),
      entries: registry.entries.map(e => ({
        id: e.id,
        subjectDid: e.subjectDid,
        metadata: e.metadata,
        status: e.status,
        addedByDid: e.addedByDid,
        createdAt: e.createdAt.toISOString(),
        updatedAt: e.updatedAt.toISOString()
      }))
    };
  }
}
