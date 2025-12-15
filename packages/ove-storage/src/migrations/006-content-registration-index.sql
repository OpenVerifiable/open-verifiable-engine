-- Content Registration Index Table
-- Specialized index for Content Registration credentials
-- Extends the general OVE pattern with content-specific fields
-- Epic: Duplicate Detection & Content Registrar

-- Specialized index for Content Registration credentials
CREATE TABLE IF NOT EXISTS content_registration_index (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Entity/Custodian pattern (inherited from OVE)
  entity_id TEXT NOT NULL,                           -- DID of content creator
  custodian_id TEXT NOT NULL,                        -- DID of storage provider
  
  -- Content identification
  content_hash TEXT NOT NULL,                        -- SHA-256 hash (indexed)
  perceptual_hash_soft TEXT,                         -- 8x8 perceptual hash
  perceptual_hash_medium TEXT,                       -- 16x16 perceptual hash  
  perceptual_hash_precise TEXT,                      -- 24x24 perceptual hash
  
  -- Storage references
  storage_uri TEXT NOT NULL,                         -- Object storage URI (s3://, file://, etc.)
  dlr_id TEXT NOT NULL,                               -- Full DLR ID on Cheqd (for verification)
  resource_id TEXT NOT NULL,                          -- Resource ID for querying
  
  -- Public accessibility flags
  is_publicly_accessible BOOLEAN DEFAULT FALSE,      -- Has schema:url
  public_url TEXT,                                    -- schema:url if publicly accessible
  storage_path TEXT,                                  -- ov:path for storage retrieval
  
  -- Status tracking
  registration_status TEXT,                           -- pending | verified | published
  account_id TEXT,                                    -- schema:accountId if public
  
  -- Timestamps
  registered_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Foreign key to general index (optional, for cross-referencing)
  ove_object_id TEXT REFERENCES ove_objects_index(id),
  
  -- Constraints
  CONSTRAINT unique_dlr UNIQUE(dlr_id),
  CONSTRAINT unique_storage_uri_reg UNIQUE(storage_uri)
);

-- Indexes for fast querying
CREATE INDEX IF NOT EXISTS idx_content_hash ON content_registration_index(content_hash);
CREATE INDEX IF NOT EXISTS idx_perceptual_soft ON content_registration_index(perceptual_hash_soft);
CREATE INDEX IF NOT EXISTS idx_perceptual_medium ON content_registration_index(perceptual_hash_medium);
CREATE INDEX IF NOT EXISTS idx_perceptual_precise ON content_registration_index(perceptual_hash_precise);
CREATE INDEX IF NOT EXISTS idx_entity_id_reg ON content_registration_index(entity_id);
CREATE INDEX IF NOT EXISTS idx_custodian_id_reg ON content_registration_index(custodian_id);
CREATE INDEX IF NOT EXISTS idx_public_access ON content_registration_index(is_publicly_accessible);
CREATE INDEX IF NOT EXISTS idx_status_reg ON content_registration_index(registration_status);
CREATE INDEX IF NOT EXISTS idx_registered_at ON content_registration_index(registered_at);
CREATE INDEX IF NOT EXISTS idx_ove_object_id_reg ON content_registration_index(ove_object_id);

-- Apply updated_at trigger
DROP TRIGGER IF EXISTS update_content_registration_modtime ON content_registration_index;
CREATE TRIGGER update_content_registration_modtime
  BEFORE UPDATE ON content_registration_index
  FOR EACH ROW
  EXECUTE FUNCTION update_modified_column();

-- Enable Row-Level Security (for Logto compatibility)
ALTER TABLE content_registration_index ENABLE ROW LEVEL SECURITY;

-- RLS policy for public access (adjust for production)
DROP POLICY IF EXISTS content_registration_public_access ON content_registration_index;
CREATE POLICY content_registration_public_access ON content_registration_index
  FOR ALL
  USING (true)
  WITH CHECK (true);




