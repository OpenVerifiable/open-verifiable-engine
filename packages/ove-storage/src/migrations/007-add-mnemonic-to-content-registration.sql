-- Add mnemonic phrase column to content_registration_index
-- Allows users to query content by memorable mnemonic phrase instead of hash
-- Epic: Duplicate Detection & Content Registrar

-- Add mnemonic column (derived from content_hash)
ALTER TABLE content_registration_index
  ADD COLUMN IF NOT EXISTS content_hash_mnemonic TEXT;

-- Create index for mnemonic queries
CREATE INDEX IF NOT EXISTS idx_content_hash_mnemonic ON content_registration_index(content_hash_mnemonic);

-- Add comment explaining the mnemonic
COMMENT ON COLUMN content_registration_index.content_hash_mnemonic IS 
  'Human-readable mnemonic phrase (24 words) derived from content_hash for easy content lookup';

