-- OVE Objects Index Table
-- General purpose index for all OVE objects following entity/custodian pattern
-- Epic: Duplicate Detection & Content Registrar

-- General OVE objects index table
CREATE TABLE IF NOT EXISTS ove_objects_index (
  id             TEXT PRIMARY KEY,                    -- urn:ove:object:uuid
  entity_id      TEXT NOT NULL,                       -- DID of content creator/owner
  custodian_id   TEXT NOT NULL,                       -- DID of storage/service provider
  schema_uri     TEXT NOT NULL,                       -- Schema identifier
  schema_version TEXT,                                -- Schema version
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status         TEXT NOT NULL DEFAULT 'active',     -- active | archived | revoked | deleted_marker
  content_type   TEXT,                                -- MIME type
  size           BIGINT,                              -- Size in bytes
  content_hash   TEXT,                                -- SHA-256 hash
  storage_uri    TEXT NOT NULL,                       -- s3://, file://, ipfs://, https://
  tags           TEXT[],                              -- Searchable tags
  labels         JSONB DEFAULT '{}',                  -- Key-value labels
  projection     JSONB DEFAULT '{}',                  -- Schema-specific queryable fields
  
  -- Constraints
  CONSTRAINT unique_storage_uri UNIQUE(storage_uri)
);

-- Indexes for fast querying
CREATE INDEX IF NOT EXISTS idx_ove_objects_entity_id ON ove_objects_index(entity_id);
CREATE INDEX IF NOT EXISTS idx_ove_objects_custodian_id ON ove_objects_index(custodian_id);
CREATE INDEX IF NOT EXISTS idx_ove_objects_schema_uri ON ove_objects_index(schema_uri);
CREATE INDEX IF NOT EXISTS idx_ove_objects_content_hash ON ove_objects_index(content_hash);
CREATE INDEX IF NOT EXISTS idx_ove_objects_status ON ove_objects_index(status);
CREATE INDEX IF NOT EXISTS idx_ove_objects_tags ON ove_objects_index USING GIN(tags);
CREATE INDEX IF NOT EXISTS idx_ove_objects_labels ON ove_objects_index USING GIN(labels);
CREATE INDEX IF NOT EXISTS idx_ove_objects_projection ON ove_objects_index USING GIN(projection);
CREATE INDEX IF NOT EXISTS idx_ove_objects_created_at ON ove_objects_index(created_at);

-- Updated timestamp trigger
-- Reusable trigger function for updated_at (may already exist from init.sql)
CREATE OR REPLACE FUNCTION update_modified_column()
RETURNS TRIGGER AS $$
BEGIN
   NEW.updated_at = NOW();
   RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply trigger to ove_objects_index
DROP TRIGGER IF EXISTS update_ove_objects_modtime ON ove_objects_index;
CREATE TRIGGER update_ove_objects_modtime
  BEFORE UPDATE ON ove_objects_index
  FOR EACH ROW
  EXECUTE FUNCTION update_modified_column();

-- Enable Row-Level Security (for Logto compatibility)
ALTER TABLE ove_objects_index ENABLE ROW LEVEL SECURITY;

-- RLS policy for public access (adjust for production)
DROP POLICY IF EXISTS ove_objects_public_access ON ove_objects_index;
CREATE POLICY ove_objects_public_access ON ove_objects_index
  FOR ALL
  USING (true)
  WITH CHECK (true);




