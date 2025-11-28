-- Trust Records Table
-- Stores verifiable evidence for each uploaded asset

CREATE TABLE IF NOT EXISTS trust_records (
  id UUID PRIMARY KEY,
  hash VARCHAR(64) UNIQUE NOT NULL,
  entity_id TEXT,
  data JSONB NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  tenant_id VARCHAR(21)
);

-- Enable Row-Level Security (required by Logto)
ALTER TABLE trust_records ENABLE ROW LEVEL SECURITY;

-- Create RLS policy for public access (adjust for production)
DROP POLICY IF EXISTS trust_records_public_access ON trust_records;
CREATE POLICY trust_records_public_access ON trust_records
  FOR ALL
  USING (true)
  WITH CHECK (true);

-- Index on hash for fast lookups
CREATE INDEX IF NOT EXISTS idx_trust_records_hash ON trust_records(hash);

-- Index on entity_id for querying all records belonging to an entity
CREATE INDEX IF NOT EXISTS idx_trust_records_entity_id ON trust_records(entity_id);

-- Updated_at trigger
CREATE OR REPLACE FUNCTION update_modified_column()
RETURNS TRIGGER AS $$
BEGIN
   NEW.updated_at = NOW();
   RETURN NEW;
END;
$$ language 'plpgsql';

DROP TRIGGER IF EXISTS update_trust_records_modtime ON trust_records;

CREATE TRIGGER update_trust_records_modtime
  BEFORE UPDATE ON trust_records
  FOR EACH ROW
  EXECUTE FUNCTION update_modified_column();

-- System Configuration Table
-- Stores application configuration like Logto App ID
CREATE TABLE IF NOT EXISTS system_config (
  key VARCHAR(255) PRIMARY KEY,
  value TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable RLS for Logto compatibility
ALTER TABLE system_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY system_config_allow_all ON system_config FOR ALL USING (true);


