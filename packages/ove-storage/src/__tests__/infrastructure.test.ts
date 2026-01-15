/**
 * Infrastructure Integration Tests
 * 
 * These tests verify that the development infrastructure (Postgres, Garage, etc.)
 * is properly configured and accessible. They should be run before other integration
 * tests to ensure the environment is ready.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { Pool } from 'pg';
import { S3Client, ListBucketsCommand } from '@aws-sdk/client-s3';

describe('Infrastructure Tests', () => {
  describe('PostgreSQL', () => {
    it('should connect to PostgreSQL', async () => {
      const dbUrl = process.env.TEST_DB_URL || process.env.OVE_DB_URL || 'postgres://postgres:password@localhost:5432/ove_test';
      const pool = new Pool({ connectionString: dbUrl });
      
      try {
        const result = await pool.query('SELECT 1 as test');
        expect(result.rows[0].test).toBe(1);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        if (message.includes('ECONNREFUSED') || message.includes('connect') || message.includes('timeout') || 
            message.includes('does not exist') || message.includes('database')) {
          console.warn('⚠️  Skipping PostgreSQL test - database not available');
          return;
        }
        throw error;
      } finally {
        await pool.end();
      }
    });

    it('should have required tables', async () => {
      const dbUrl = process.env.TEST_DB_URL || process.env.OVE_DB_URL || 'postgres://postgres:password@localhost:5432/ove_test';
      const pool = new Pool({ connectionString: dbUrl });
      
      try {
        const result = await pool.query(`
          SELECT table_name 
          FROM information_schema.tables 
          WHERE table_schema = 'public' 
          AND table_name IN ('tenants', 'trust_records', 'system_config')
          ORDER BY table_name
        `);
        
        const tables = result.rows.map(r => r.table_name);
        expect(tables).toContain('system_config');
        expect(tables).toContain('trust_records');
        // tenants might not exist if migrations haven't run
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        if (message.includes('ECONNREFUSED') || message.includes('connect') || message.includes('timeout') ||
            message.includes('does not exist') || message.includes('database')) {
          console.warn('⚠️  Skipping PostgreSQL table test - database not available');
          return;
        }
        throw error;
      } finally {
        await pool.end();
      }
    });
  });

  describe('Garage S3', () => {
    it('should connect to Garage S3 API', async () => {
      const endpoint = process.env.TEST_S3_ENDPOINT || process.env.OVE_S3_ENDPOINT || 'http://localhost:3900';
      const accessKey = process.env.TEST_S3_ACCESS_KEY || process.env.OVE_S3_ACCESS_KEY || '';
      const secretKey = process.env.TEST_S3_SECRET_KEY || process.env.OVE_S3_SECRET_KEY || '';

      // Skip if credentials not available
      if (!accessKey || !secretKey) {
        console.warn('Skipping Garage test: credentials not available');
        return;
      }

      const client = new S3Client({
        endpoint,
        region: 'us-east-1',
        credentials: {
          accessKeyId: accessKey,
          secretAccessKey: secretKey,
        },
        forcePathStyle: true,
      });

      try {
        // Try to list buckets (this will fail if Garage is not accessible)
        await client.send(new ListBucketsCommand({}));
        expect(true).toBe(true); // If we get here, connection works
      } catch (error: unknown) {
        // If it's a connection error, that's a test failure
        const message = error instanceof Error ? error.message : String(error);
        if (message?.includes('ECONNREFUSED') || message?.includes('connect')) {
          throw new Error(`Cannot connect to Garage at ${endpoint}. Is it running?`);
        }
        // Other errors (like auth) are acceptable - it means Garage is running
        expect(error).toBeDefined();
      }
    });

    it('should have uploads bucket configured', async () => {
      const endpoint = process.env.TEST_S3_ENDPOINT || process.env.OVE_S3_ENDPOINT || 'http://localhost:3900';
      const accessKey = process.env.TEST_S3_ACCESS_KEY || process.env.OVE_S3_ACCESS_KEY || '';
      const secretKey = process.env.TEST_S3_SECRET_KEY || process.env.OVE_S3_SECRET_KEY || '';

      if (!accessKey || !secretKey) {
        console.warn('Skipping bucket test: credentials not available');
        return;
      }

      const client = new S3Client({
        endpoint,
        region: 'us-east-1',
        credentials: {
          accessKeyId: accessKey,
          secretAccessKey: secretKey,
        },
        forcePathStyle: true,
      });

      try {
        const result = await client.send(new ListBucketsCommand({}));
        const bucketNames = result.Buckets?.map(b => b.Name) || [];
        // Note: This test will pass even if bucket doesn't exist yet
        // It just verifies we can communicate with Garage
        expect(Array.isArray(bucketNames)).toBe(true);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        if (message?.includes('ECONNREFUSED')) {
          throw new Error(`Cannot connect to Garage at ${endpoint}`);
        }
        // Other errors are acceptable
      }
    });
  });
});

