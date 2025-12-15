-- Upload Proofs Index Table
-- Stores proof-of-upload credentials and DLR references
-- Epic: Duplicate Detection & Content Registrar

CREATE TABLE IF NOT EXISTS upload_proofs_index (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id TEXT NOT NULL,                           -- DID of content creator
  content_hash TEXT NOT NULL UNIQUE,                 -- SHA-256 hash (indexed)
  perceptual_hash_soft TEXT,                         -- 8x8 perceptual hash
  perceptual_hash_medium TEXT,                       -- 16x16 perceptual hash  
  perceptual_hash_precise TEXT,                      -- 24x24 perceptual hash
  dlr_id TEXT NOT NULL UNIQUE,                       -- Full DLR ID on Cheqd (for verification)
  resource_id TEXT NOT NULL,                          -- Resource ID for querying
  uploaded_at TIMESTAMPTZ NOT NULL,                  -- Timestamp when uploaded
  created_at TIMESTAMPTZ DEFAULT NOW(),              -- Timestamp when record created
  
  -- Constraints
  CONSTRAINT unique_content_hash_upload UNIQUE(content_hash),
  CONSTRAINT unique_dlr_upload UNIQUE(dlr_id)
);

-- Indexes for fast querying
CREATE INDEX IF NOT EXISTS idx_upload_entity_id ON upload_proofs_index(entity_id);
CREATE INDEX IF NOT EXISTS idx_upload_content_hash ON upload_proofs_index(content_hash);
CREATE INDEX IF NOT EXISTS idx_upload_perceptual_soft ON upload_proofs_index(perceptual_hash_soft);
CREATE INDEX IF NOT EXISTS idx_upload_perceptual_medium ON upload_proofs_index(perceptual_hash_medium);
CREATE INDEX IF NOT EXISTS idx_upload_perceptual_precise ON upload_proofs_index(perceptual_hash_precise);
CREATE INDEX IF NOT EXISTS idx_upload_uploaded_at ON upload_proofs_index(uploaded_at);

-- Apply updated_at trigger (if needed in future)
-- For now, we only track created_at

-- Enable Row-Level Security (for Logto compatibility)
ALTER TABLE upload_proofs_index ENABLE ROW LEVEL SECURITY;

-- RLS policy for public access (adjust for production)
DROP POLICY IF EXISTS upload_proofs_public_access ON upload_proofs_index;
CREATE POLICY upload_proofs_public_access ON upload_proofs_index
  FOR ALL
  USING (true)
  WITH CHECK (true);




