import type { VerifiableCredential } from '@veramo/core';
import Ajv2020 from 'ajv/dist/2020.js';
import type { ErrorObject, ValidateFunction } from 'ajv';
import type { Ajv as AjvType } from 'ajv';
import { readFileSync, existsSync, readdirSync, statSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

// Handle ESM/CJS interop for Ajv
// Ajv2020 is exported as default, but we need to extract the class
const Ajv = ('default' in Ajv2020 && typeof Ajv2020.default === 'function') 
  ? Ajv2020.default 
  : (Ajv2020 as unknown as typeof Ajv2020.default);

// Get the directory of the current module (for ESM)
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export interface CredentialSchema {
  id: string;  // Schema ID
  title: string;
  description?: string;
  category: 'content' | 'identity' | 'rights' | 'trust';
  version: string;
  content: Record<string, unknown>;  // JSON Schema
  trustFrameworks: string[];  // Which frameworks recognize this schema
  ocaBundleId?: string;  // Associated OCA overlay bundle
  didLinkedResource?: string;  // DLR on Cheqd
}

export interface SchemaSource {
  name: string;
  baseUrl: string;
  paths: string[];
  type: 'github' | 'local' | 'cheqd';
}

/**
 * Schema Registry
 * 
 * Loads and manages credential schemas from multiple sources:
 * - GitHub (decentralized-identity/credential-schemas)
 * - Local filesystem
 * - Cheqd DID-Linked Resources
 */
export class SchemaRegistry {
  private schemas = new Map<string, CredentialSchema>();
  private ajv: AjvType;

  constructor() {
    this.ajv = new Ajv({ allErrors: true }) as AjvType;
  }

  /**
   * Load schemas from multiple sources
   */
  async loadSchemas(): Promise<void> {
    // Load local schemas first (before trying GitHub)
    await this.loadLocalSchemas();
    
    // Load from DIF credential-schemas repository
    // Primary source: OpenVerifiable folder
    await this.loadFromGitHub(
      'decentralized-identity/credential-schemas',
      'community-schemas/OpenVerifiable/draft-schemas'
    );
    
    // Also load from other sources for compatibility
    await this.loadFromGitHub(
      'decentralized-identity/credential-schemas',
      'community-schemas/OriginVault/draft-schemas'
    );
    // await this.loadFromGitHub(
    //   'decentralized-identity/credential-schemas',
    //   'community-schemas/CAWG/draft-schemas'
    // );
    // await this.loadFromGitHub(
    //   'decentralized-identity/credential-schemas',
    //   'community-schemas/ForwardPermission/draft-schemas'
    // );
  }

  /**
   * Load schemas from GitHub repository
   */
  private async loadFromGitHub(
    repo: string,
    path: string
  ): Promise<void> {
    try {
      // List directories in the schema path
      const listUrl = `https://api.github.com/repos/${repo}/contents/${path}`;
      const response = await fetch(listUrl);

      if (!response.ok) {
        console.warn(`Failed to fetch schema list from ${listUrl}: ${response.statusText}`);
        return;
      }

      const items = await response.json() as Array<{ type: string; name: string }>;
      const directories = items.filter((item) => item.type === 'dir');

      for (const dir of directories) {
        await this.loadSchemaFromGitHub(repo, `${path}/${dir.name}`);
      }
    } catch (error) {
      console.error(`Error loading schemas from GitHub ${repo}/${path}:`, error);
    }
  }

  /**
   * Load a single schema from GitHub
   */
  private async loadSchemaFromGitHub(
    repo: string,
    schemaPath: string
  ): Promise<void> {
    try {
      const baseUrl = `https://raw.githubusercontent.com/${repo}/main/${schemaPath}`;
      const schemaUrl = `${baseUrl}/schema.json`;

      const response = await fetch(schemaUrl);
      if (!response.ok) {
        return; // Schema file doesn't exist
      }

      const schemaContent = await response.json() as Record<string, unknown>;

      // Use the schema's $id as the primary identifier (this is what AJV uses internally)
      const schemaId = (typeof schemaContent.$id === 'string' ? schemaContent.$id : null) || schemaUrl || schemaPath.split('/').pop() || 'unknown';
      
      // Check if schema already exists (e.g., loaded from local filesystem)
      // AJV registers schemas by their $id field, so check that first
      if (typeof schemaContent.$id === 'string') {
        const schemaIdStr = schemaContent.$id;
        if (this.schemas.has(schemaIdStr) || this.ajv.getSchema(schemaIdStr)) {
          // Schema already loaded, skip
          return;
        }
      }
      
      // Also check by our computed schemaId
      if (this.schemas.has(schemaId) || this.ajv.getSchema(schemaId)) {
        // Schema already loaded, skip
        return;
      }

      // Extract schema metadata
      const schema: CredentialSchema = {
        id: schemaId,
        title: (typeof schemaContent.title === 'string' ? schemaContent.title : null) || schemaPath.split('/').pop() || 'Untitled Schema',
        description: typeof schemaContent.description === 'string' ? schemaContent.description : undefined,
        category: this.determineCategory(schemaContent),
        version: (typeof schemaContent.version === 'string' ? schemaContent.version : null) || '1.0.0',
        content: schemaContent,
        trustFrameworks: this.extractTrustFrameworks(schemaContent),
        ocaBundleId: typeof schemaContent.ocaBundleId === 'string' ? schemaContent.ocaBundleId : undefined,
      };

      this.schemas.set(schema.id, schema);
      this.ajv.addSchema(schemaContent, schema.id);
    } catch (error) {
      // Only log if it's not a duplicate schema error
      if (!(error instanceof Error && error.message.includes('already exists'))) {
        console.warn(`Failed to load schema from ${schemaPath}:`, error);
      }
    }
  }

  /**
   * Load schemas from local filesystem
   * Checks for schemas in the DIF credential-schemas repository and CAWG assertion docs
   */
  private async loadLocalSchemas(): Promise<void> {
    // Only load from filesystem in Node.js environment
    if (typeof process === 'undefined' || !process.versions?.node) {
      return;
    }

    try {
      // Possible base paths for the DIF credential-schemas repo
      // Check relative to common workspace structures
      const possibleBasePaths = [
        // Check if DIF repo is a sibling directory
        join(__dirname, '../../../../../../DIF/credential-schemas'),
        join(__dirname, '../../../../../DIF/credential-schemas'),
        join(__dirname, '../../../../DIF/credential-schemas'),
        // Check if we're in a monorepo structure
        join(process.cwd(), '../DIF/credential-schemas'),
        join(process.cwd(), '../../DIF/credential-schemas'),
        // Check environment variable if set
        process.env.DIF_CREDENTIAL_SCHEMAS_PATH,
        // Absolute path fallback
        '/home/luke-nispel/apps/DIF/credential-schemas'
      ].filter(Boolean) as string[];

      let basePath: string | null = null;
      for (const path of possibleBasePaths) {
        if (path && existsSync(path)) {
          basePath = path;
          break;
        }
      }

      if (!basePath) {
        console.warn('DIF credential-schemas directory not found locally, will try GitHub');
        return;
      }

      // Load CAWG Identity Claims Aggregation Credential schema
      const cawgSchemaPath = join(
        basePath,
        'community-schemas/CAWG/draft-schemas/IdentityClaimsAggregationCredential/schema.json'
      );
      if (existsSync(cawgSchemaPath)) {
        await this.loadSchemaFromFile(cawgSchemaPath);
      }

      // Load ForwardPermissionsCredential schema
      const forwardPermSchemaPath = join(
        basePath,
        'community-schemas/ForwardPermission/draft-schemas/ForwardPermissionsCredential/schema.json'
      );
      if (existsSync(forwardPermSchemaPath)) {
        await this.loadSchemaFromFile(forwardPermSchemaPath);
      }

      // Also check CAWG assertion docs directories for schemas
      const cawgIdentityAssertionPath = join(
        basePath,
        '../cawg-identity-assertion/docs/modules/ROOT/attachments/ica/schema/vc2.0/index.json'
      );
      if (existsSync(cawgIdentityAssertionPath)) {
        await this.loadSchemaFromFile(cawgIdentityAssertionPath);
      }

      const cawgEndorsementAssertionPath = join(
        basePath,
        '../cawg-endorsement-assertion/docs/modules/ROOT/attachments/schema/v2.0/index.json'
      );
      if (existsSync(cawgEndorsementAssertionPath)) {
        await this.loadSchemaFromFile(cawgEndorsementAssertionPath);
      }

      // Try to load all schemas from OpenVerifiable and OriginVault if they exist
      const openVerifiablePath = join(
        basePath,
        'community-schemas/OpenVerifiable/draft-schemas'
      );
      if (existsSync(openVerifiablePath)) {
        await this.loadSchemasFromDirectory(openVerifiablePath);
      }

      const originVaultPath = join(
        basePath,
        'community-schemas/OriginVault/draft-schemas'
      );
      if (existsSync(originVaultPath)) {
        await this.loadSchemasFromDirectory(originVaultPath);
      }

    } catch (error) {
      console.warn('Failed to load local schemas:', error);
    }
  }

  /**
   * Load a schema from a local file
   */
  private async loadSchemaFromFile(filePath: string): Promise<void> {
    try {
      const schemaContent = JSON.parse(readFileSync(filePath, 'utf-8')) as Record<string, unknown>;

      // Extract schema metadata
      const schema: CredentialSchema = {
        id: (typeof schemaContent.$id === 'string' ? schemaContent.$id : null) || filePath.split('/').pop()?.replace('.json', '') || 'unknown',
        title: (typeof schemaContent.title === 'string' ? schemaContent.title : null) || filePath.split('/').pop()?.replace('.json', '') || 'Untitled Schema',
        description: typeof schemaContent.description === 'string' ? schemaContent.description : undefined,
        category: this.determineCategory(schemaContent),
        version: (typeof schemaContent.version === 'string' ? schemaContent.version : null) || '1.0.0',
        content: schemaContent,
        trustFrameworks: this.extractTrustFrameworks(schemaContent),
        ocaBundleId: typeof schemaContent.ocaBundleId === 'string' ? schemaContent.ocaBundleId : undefined,
      };

      // Only add if not already loaded (local takes precedence)
      if (!this.schemas.has(schema.id)) {
        this.schemas.set(schema.id, schema);
        this.ajv.addSchema(schemaContent, schema.id);
        console.log(`Loaded local schema: ${schema.title} (${schema.id})`);
      }
    } catch (error) {
      console.warn(`Failed to load schema from ${filePath}:`, error);
    }
  }

  /**
   * Load all schemas from a directory (recursively)
   */
  private async loadSchemasFromDirectory(dirPath: string): Promise<void> {
    try {
      const entries = readdirSync(dirPath);
      
      for (const entry of entries) {
        const entryPath = join(dirPath, entry);
        const stat = statSync(entryPath);
        
        if (stat.isDirectory()) {
          // Recursively check subdirectories
          await this.loadSchemasFromDirectory(entryPath);
        } else if (entry === 'schema.json' || entry.endsWith('.schema.json')) {
          // Found a schema file
          await this.loadSchemaFromFile(entryPath);
        }
      }
    } catch (error) {
      console.warn(`Failed to load schemas from directory ${dirPath}:`, error);
    }
  }

  /**
   * Get schema by ID
   */
  async getSchema(schemaId: string): Promise<CredentialSchema | null> {
    return this.schemas.get(schemaId) || null;
  }

  /**
   * Get schemas for a trust framework
   */
  async getSchemasForFramework(frameworkId: string): Promise<CredentialSchema[]> {
    return Array.from(this.schemas.values()).filter(
      schema => schema.trustFrameworks.includes(frameworkId)
    );
  }

  /**
   * List all schemas
   */
  async listSchemas(): Promise<CredentialSchema[]> {
    return Array.from(this.schemas.values());
  }

  /**
   * Validate credential against schema
   */
  async validateCredential(
    credential: VerifiableCredential,
    schemaId?: string
  ): Promise<{ valid: boolean; errors: string[] }> {
    const schema = schemaId 
      ? await this.getSchema(schemaId)
      : await this.detectSchema(credential);

    if (!schema) {
      return { valid: false, errors: ['Schema not found'] };
    }

    // Validate credentialSubject against schema
    const validate = this.ajv.getSchema(schema.id);
    if (!validate) {
      return { valid: false, errors: ['Schema validator not found'] };
    }

    const valid = validate(credential.credentialSubject);

    return {
      valid: !!valid,
      errors: (validate.errors as ErrorObject[] | undefined)?.map(e => `${e.instancePath}: ${e.message}`) || [],
    };
  }

  /**
   * Detect schema from credential type
   */
  private async detectSchema(credential: VerifiableCredential): Promise<CredentialSchema | null> {
    // Try to match by credential type
    const types = credential.type || [];
    
    for (const type of types) {
      // Try exact match first
      const exactMatch = Array.from(this.schemas.values()).find(
        s => s.id === type || s.title === type
      );
      if (exactMatch) {
        return exactMatch;
      }

      // Try partial match (e.g., "PoUCredential" matches "proof-of-upload")
      const partialMatch = Array.from(this.schemas.values()).find(
        s => s.id.toLowerCase().includes(type.toLowerCase()) ||
             type.toLowerCase().includes(s.id.toLowerCase())
      );
      if (partialMatch) {
        return partialMatch;
      }
    }

    return null;
  }

  /**
   * Determine schema category from content
   */
  private determineCategory(schema: Record<string, unknown>): CredentialSchema['category'] {
    const id = ((schema.$id as string) || '').toLowerCase();
    const title = ((schema.title as string) || '').toLowerCase();

    if (id.includes('identity') || title.includes('identity') || title.includes('user')) {
      return 'identity';
    }
    if (id.includes('rights') || title.includes('rights') || title.includes('license')) {
      return 'rights';
    }
    if (id.includes('trust') || title.includes('trust') || title.includes('endorsement')) {
      return 'trust';
    }
    
    return 'content'; // Default
  }

  /**
   * Extract trust frameworks from schema metadata
   */
  private extractTrustFrameworks(schema: Record<string, unknown>): string[] {
    // Check for trustFrameworks field
    if (Array.isArray(schema.trustFrameworks)) {
      return schema.trustFrameworks;
    }

    // Default to OV framework
    return ['ov-default'];
  }
}

