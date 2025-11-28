-- Multi-Tenant Tables
-- Epic 2: Tenant Access Policies

-- Tenants/Namespaces (Patreon, LinkedIn, etc.)
CREATE TABLE IF NOT EXISTS tenants (
  id VARCHAR(255) PRIMARY KEY,  -- 'patreon', 'linkedin', 'behance'
  name TEXT NOT NULL,
  namespace_did TEXT UNIQUE NOT NULL,  -- Namespace's root DID
  trust_framework_id TEXT,  -- Which framework they use
  metadata JSONB,  -- Branding, OCA bundle refs, policies
  created_at TIMESTAMP DEFAULT NOW()
);

-- Ensure namespace_did column exists (for existing tables)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'tenants') THEN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_name = 'tenants' AND column_name = 'namespace_did'
    ) THEN
      ALTER TABLE tenants ADD COLUMN namespace_did TEXT;
      -- Add unique constraint only if table is empty or we can make it unique
      IF NOT EXISTS (SELECT 1 FROM tenants) THEN
        ALTER TABLE tenants ADD CONSTRAINT tenants_namespace_did_unique UNIQUE (namespace_did);
      END IF;
    END IF;
  END IF;
END $$;

-- API Keys (Cheqd Studio compatible)
CREATE TABLE IF NOT EXISTS "apiKey" (
  "apiKeyHash" TEXT PRIMARY KEY,
  "apiKey" TEXT NOT NULL,  -- Encrypted
  "name" TEXT NOT NULL,
  "revoked" BOOLEAN DEFAULT FALSE,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "createdAt" TIMESTAMPTZ DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ,
  "customerId" VARCHAR(255),  -- Optional, for Studio compatibility
  "userId" VARCHAR(255),  -- Logto user ID
  "tenantId" VARCHAR(255) REFERENCES tenants(id),
  "fingerprint" VARCHAR(255) UNIQUE NOT NULL
);

-- Entities (operational controller mapping)
CREATE TABLE IF NOT EXISTS entities (
  did TEXT PRIMARY KEY,
  tenant_id VARCHAR(255) REFERENCES tenants(id),
  controller_user_id TEXT,  -- Logto user ID who can control this entity
  type TEXT CHECK (type IN ('storage', 'persona', 'group', 'content')),
  metadata JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Trust Frameworks Registry
CREATE TABLE IF NOT EXISTS trust_frameworks (
  id VARCHAR(255) PRIMARY KEY,  -- 'ov-default', 'patreon-creator-trust', 'behance-pro'
  name TEXT NOT NULL,
  description TEXT,
  issuer_did TEXT NOT NULL,  -- Who defines this framework
  credential_types TEXT[],  -- Which VCs are part of this framework
  policy_rules JSONB,  -- Required credentials, thresholds, etc.
  metadata JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Update trust_records with additional columns
ALTER TABLE trust_records 
  ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(255) REFERENCES tenants(id),
  ADD COLUMN IF NOT EXISTS controller_user_id TEXT,
  ADD COLUMN IF NOT EXISTS content_entity_did TEXT;

-- Update RLS policy for tenant isolation
DROP POLICY IF EXISTS tenant_isolation ON trust_records;
CREATE POLICY tenant_isolation ON trust_records
  USING (
    tenant_id = current_setting('app.current_tenant_id', true) OR
    controller_user_id = current_setting('app.current_user_id', true) OR
    tenant_id IS NULL  -- Allow legacy records without tenant_id
  );

-- Indexes (only create if table and column exist)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'tenants' AND column_name = 'namespace_did'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_tenants_namespace_did ON tenants(namespace_did);
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_api_key_tenant_id ON "apiKey"("tenantId");
CREATE INDEX IF NOT EXISTS idx_api_key_fingerprint ON "apiKey"("fingerprint");
CREATE INDEX IF NOT EXISTS idx_api_key_user_id ON "apiKey"("userId");
CREATE INDEX IF NOT EXISTS idx_entities_tenant_id ON entities(tenant_id);
CREATE INDEX IF NOT EXISTS idx_entities_controller_user_id ON entities(controller_user_id);
CREATE INDEX IF NOT EXISTS idx_trust_records_tenant_id ON trust_records(tenant_id);
CREATE INDEX IF NOT EXISTS idx_trust_records_controller_user_id ON trust_records(controller_user_id);

