import type { Pool } from 'pg';
import { randomBytes, createHmac, pbkdf2Sync } from 'crypto';
import { SecretBox } from '@veramo/kms-local';
import { decodeJWT } from 'did-jwt';
import { createHash } from 'crypto';

// Constants matching cheqd-studio
const API_KEY_PREFIX = 'ove';  // OpenVerifiable Engine
const API_SECRET_KEY_LENGTH = 64;
const API_KEY_EXPIRATION_DAYS = 30;

export interface APIKeyEntity {
  apiKeyHash: string;
  apiKey: string;  // Encrypted
  name: string;
  revoked: boolean;
  expiresAt: Date;
  createdAt: Date;
  updatedAt?: Date;
  customerId?: string;  // Optional, for Studio compatibility
  userId?: string;  // Logto user ID
  tenantId?: string;
  fingerprint: string;
}

export interface APIServiceOptions {
  decryptionNeeded?: boolean;
}

export class APIKeyService {
  private secretBox: SecretBox;

  constructor(
    private pool: Pool,
    encryptionKey: string
  ) {
    if (!encryptionKey) {
      throw new Error('EXTERNAL_DB_ENCRYPTION_KEY environment variable is required but not set');
    }
    this.secretBox = new SecretBox(encryptionKey);
  }

  async create(
    apiKey: string,
    name: string,
    userId?: string,
    tenantId?: string,
    customerId?: string,
    expiresAt?: Date,
    revoked = false,
    options?: APIServiceOptions
  ): Promise<APIKeyEntity> {
    const { decryptionNeeded } = options || {};
    
    if (!apiKey) {
      throw new Error('API key is not specified');
    }
    
    if (!name) {
      throw new Error('API key name is not specified');
    }

    // Generate fingerprint (fast hash for lookup)
    const fingerprint = this.sha256(apiKey);
    
    // Generate slow hash for verification
    const apiKeyHash = await APIKeyService.hashAPIKey(apiKey);
    
    if (!expiresAt) {
      expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + API_KEY_EXPIRATION_DAYS);
    }

    // Encrypt the key
    const encryptedAPIKey = await this.encryptAPIKey(apiKey);

    // Insert into database
    const query = `
      INSERT INTO "apiKey" (
        "apiKeyHash", "apiKey", "name", "revoked", "expiresAt", 
        "createdAt", "customerId", "userId", "tenantId", "fingerprint"
      )
      VALUES ($1, $2, $3, $4, $5, NOW(), $6, $7, $8, $9)
      RETURNING *
    `;

    const result = await this.pool.query(query, [
      apiKeyHash,
      encryptedAPIKey,
      name,
      revoked,
      expiresAt,
      customerId || null,
      userId || null,
      tenantId || null,
      fingerprint,
    ]);

    const row = result.rows[0];
    const entity = this.rowToEntity(row);
    
    if (decryptionNeeded) {
      entity.apiKey = apiKey;
    }
    
    return entity;
  }

  async update(
    apiKey: string,
    updates: {
      name?: string;
      expiresAt?: Date;
      revoked?: boolean;
      tenantId?: string;
      userId?: string;
      customerId?: string;
    },
    options?: APIServiceOptions
  ): Promise<APIKeyEntity> {
    const { decryptionNeeded } = options || {};
    const existing = await this.get(apiKey, options);
    
    if (!existing) {
      throw new Error('API key not found');
    }

    const updatesList: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    if (updates.name !== undefined) {
      updatesList.push(`"name" = $${paramIndex++}`);
      values.push(updates.name);
    }

    if (updates.expiresAt !== undefined) {
      updatesList.push(`"expiresAt" = $${paramIndex++}`);
      values.push(updates.expiresAt);
    }

    if (updates.revoked !== undefined) {
      updatesList.push(`"revoked" = $${paramIndex++}`);
      values.push(updates.revoked);
    }

    if (updates.tenantId !== undefined) {
      updatesList.push(`"tenantId" = $${paramIndex++}`);
      values.push(updates.tenantId || null);
    }

    if (updates.userId !== undefined) {
      updatesList.push(`"userId" = $${paramIndex++}`);
      values.push(updates.userId || null);
    }

    if (updates.customerId !== undefined) {
      updatesList.push(`"customerId" = $${paramIndex++}`);
      values.push(updates.customerId || null);
    }

    if (updatesList.length === 0) {
      return existing;
    }

    updatesList.push(`"updatedAt" = NOW()`);
    values.push(existing.fingerprint);

    const query = `
      UPDATE "apiKey"
      SET ${updatesList.join(', ')}
      WHERE "fingerprint" = $${paramIndex}
      RETURNING *
    `;

    const result = await this.pool.query(query, values);
    const entity = this.rowToEntity(result.rows[0]);
    
    if (decryptionNeeded) {
      entity.apiKey = await this.decryptAPIKey(entity.apiKey);
    }
    
    return entity;
  }

  async revoke(apiKey: string, options?: APIServiceOptions): Promise<APIKeyEntity> {
    return this.update(apiKey, { revoked: true }, options);
  }

  async get(apiKey: string, options?: APIServiceOptions): Promise<APIKeyEntity | null> {
    const fingerprint = this.sha256(apiKey);
    
    const query = `
      SELECT * FROM "apiKey"
      WHERE "fingerprint" = $1
    `;
    
    const result = await this.pool.query(query, [fingerprint]);
    
    if (result.rows.length === 0) {
      return null;
    }

    const entity = this.rowToEntity(result.rows[0]);

    // Validate expiry
    if (entity.revoked) {
      throw new Error('API Key is revoked');
    }

    if (entity.expiresAt < new Date()) {
      throw new Error('API Key is expired');
    }

    // Hash comparison (supports PBKDF2)
    const isValid = await APIKeyService.compareAPIKey(apiKey, entity.apiKeyHash);
    if (!isValid) {
      throw new Error('Invalid API key');
    }

    if (options?.decryptionNeeded) {
      entity.apiKey = await this.decryptAPIKey(entity.apiKey);
    }

    return entity;
  }

  async find(
    where: Partial<APIKeyEntity>,
    options?: APIServiceOptions
  ): Promise<APIKeyEntity[]> {
    const { decryptionNeeded } = options || {};
    const conditions: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    if (where.tenantId !== undefined) {
      conditions.push(`"tenantId" = $${paramIndex++}`);
      values.push(where.tenantId);
    }

    if (where.userId !== undefined) {
      conditions.push(`"userId" = $${paramIndex++}`);
      values.push(where.userId);
    }

    if (where.customerId !== undefined) {
      conditions.push(`"customerId" = $${paramIndex++}`);
      values.push(where.customerId);
    }

    if (where.revoked !== undefined) {
      conditions.push(`"revoked" = $${paramIndex++}`);
      values.push(where.revoked);
    }

    const whereClause = conditions.length > 0 
      ? `WHERE ${conditions.join(' AND ')}`
      : '';

    const query = `
      SELECT * FROM "apiKey"
      ${whereClause}
      ORDER BY "createdAt" DESC
    `;

    const result = await this.pool.query(query, values);
    const entities = result.rows.map(row => this.rowToEntity(row));

    if (decryptionNeeded) {
      for (const entity of entities) {
        entity.apiKey = await this.decryptAPIKey(entity.apiKey);
      }
    }

    return entities;
  }

  async decryptAPIKey(encryptedApiKey: string): Promise<string> {
    try {
      return await this.secretBox.decrypt(encryptedApiKey);
    } catch (error) {
      console.error('Error decrypting API key:', error);
      throw new Error(`Failed to decrypt API key: ${(error as Error)?.message || error}`);
    }
  }

  async encryptAPIKey(apiKey: string): Promise<string> {
    try {
      return await this.secretBox.encrypt(apiKey);
    } catch (error) {
      console.error('Error encrypting API key:', error);
      throw new Error(`Failed to encrypt API key: ${(error as Error)?.message || error}`);
    }
  }

  // Static utility methods
  static generateAPIKey(userId: string): string {
    const apiKey = createHmac('sha512', randomBytes(API_SECRET_KEY_LENGTH).toString('hex'))
      .update(userId)
      .digest('hex');
    return `${API_KEY_PREFIX}_${apiKey}`;
  }

  static getExpiryDateJWT(apiKey: string): Date {
    try {
      const decrypted = decodeJWT(apiKey);
      return new Date(decrypted.payload.exp ? decrypted.payload.exp * 1000 : 0);
    } catch {
      // If not a JWT, return default expiry
      const date = new Date();
      date.setDate(date.getDate() + API_KEY_EXPIRATION_DAYS);
      return date;
    }
  }

  static async hashAPIKey(apiKey: string): Promise<string> {
    try {
      // Use PBKDF2 with a fixed salt to replace bcrypt and avoid SIGSEGV
      const salt = 'ove-api-key-salt'; // Fixed salt for consistent hashing
      const hash = pbkdf2Sync(apiKey, salt, 10000, 60, 'sha512').toString('base64');
      return hash;
    } catch {
      // Fallback to a simpler hash if crypto fails
      const crypto = await import('crypto');
      return crypto.createHash('sha256').update(apiKey).digest('hex');
    }
  }

  static async compareAPIKey(apiKey: string, hash: string): Promise<boolean> {
    try {
      // Use PBKDF2 with the same fixed salt to compare hashes
      const salt = 'ove-api-key-salt'; // Same salt as used in hashing
      const computedHash = pbkdf2Sync(apiKey, salt, 10000, 60, 'sha512').toString('base64');
      return computedHash === hash;
    } catch (error) {
      console.error('Error comparing API key with crypto:', error);
      // Fallback to simple hash comparison
      const crypto = await import('crypto');
      const simpleHash = crypto.createHash('sha256').update(apiKey).digest('hex');
      return simpleHash === hash;
    }
  }

  private sha256(text: string): string {
    return createHash('sha256').update(text).digest('hex');
  }

  private rowToEntity(row: Record<string, unknown>): APIKeyEntity {
    return {
      apiKeyHash: row.apiKeyHash as string,
      apiKey: row.apiKey as string,
      name: row.name as string,
      revoked: row.revoked as boolean,
      expiresAt: new Date(row.expiresAt as string),
      createdAt: new Date(row.createdAt as string),
      updatedAt: row.updatedAt ? new Date(row.updatedAt as string) : undefined,
      customerId: (row.customerId as string | undefined) || undefined,
      userId: (row.userId as string | undefined) || undefined,
      tenantId: (row.tenantId as string | undefined) || undefined,
      fingerprint: row.fingerprint as string,
    };
  }
}

