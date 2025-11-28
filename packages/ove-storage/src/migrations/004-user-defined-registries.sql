-- User-Defined Trust Registries
-- ADR-016: Generic registry model for user-defined and system governance registries

-- Registries Table: Container for any type of registry
CREATE TABLE IF NOT EXISTS registries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_did TEXT NOT NULL,  -- DID of user/tenant/vault that owns this registry
  type VARCHAR(50) NOT NULL CHECK (type IN (
    'issuer', 'key', 'schema', 'content', 'plugin', 'app', 'engine', 'api', 'rights'
  )),
  name TEXT NOT NULL,  -- Human-readable name
  governance_framework_id VARCHAR(255) REFERENCES trust_frameworks(id),
  metadata JSONB,  -- Registry-specific config (endpoint, DLR reference, etc.)
  status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'archived')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Registry Entries Table: Individual entries in a registry
CREATE TABLE IF NOT EXISTS registry_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registry_id UUID NOT NULL REFERENCES registries(id) ON DELETE CASCADE,
  subject_did TEXT NOT NULL,  -- DID or identifier of the entry (issuer DID, key ID, schema ID, etc.)
  metadata JSONB,  -- Entry-specific data (public key, allowed credential types, permissions, etc.)
  status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'pending')),
  added_by_did TEXT,  -- DID of who added this entry
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(registry_id, subject_did)  -- One entry per subject per registry
);

-- Enable Row-Level Security for tenant isolation
ALTER TABLE registries ENABLE ROW LEVEL SECURITY;
ALTER TABLE registry_entries ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only see registries they own or system registries
CREATE POLICY registries_tenant_isolation ON registries
  USING (
    owner_did = current_setting('app.current_user_did', true) OR
    owner_did = current_setting('app.current_tenant_did', true) OR
    type IN ('engine', 'plugin', 'app')  -- System registries are public
  );

-- RLS Policy: Users can only see entries in registries they can access
CREATE POLICY registry_entries_tenant_isolation ON registry_entries
  USING (
    EXISTS (
      SELECT 1 FROM registries r
      WHERE r.id = registry_entries.registry_id
      AND (
        r.owner_did = current_setting('app.current_user_did', true) OR
        r.owner_did = current_setting('app.current_tenant_did', true) OR
        r.type IN ('engine', 'plugin', 'app')
      )
    )
  );

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_registries_owner_did ON registries(owner_did);
CREATE INDEX IF NOT EXISTS idx_registries_type ON registries(type);
CREATE INDEX IF NOT EXISTS idx_registries_status ON registries(status);
CREATE INDEX IF NOT EXISTS idx_registries_governance_framework ON registries(governance_framework_id);

CREATE INDEX IF NOT EXISTS idx_registry_entries_registry_id ON registry_entries(registry_id);
CREATE INDEX IF NOT EXISTS idx_registry_entries_subject_did ON registry_entries(subject_did);
CREATE INDEX IF NOT EXISTS idx_registry_entries_status ON registry_entries(status);

-- Ensure update_modified_column function exists (created in init.sql)
CREATE OR REPLACE FUNCTION update_modified_column()
RETURNS TRIGGER AS $$
BEGIN
   NEW.updated_at = NOW();
   RETURN NEW;
END;
$$ language 'plpgsql';

-- Updated_at trigger for registries
DROP TRIGGER IF EXISTS update_registries_modtime ON registries;
CREATE TRIGGER update_registries_modtime
  BEFORE UPDATE ON registries
  FOR EACH ROW
  EXECUTE FUNCTION update_modified_column();

-- Updated_at trigger for registry_entries
DROP TRIGGER IF EXISTS update_registry_entries_modtime ON registry_entries;
CREATE TRIGGER update_registry_entries_modtime
  BEFORE UPDATE ON registry_entries
  FOR EACH ROW
  EXECUTE FUNCTION update_modified_column();

