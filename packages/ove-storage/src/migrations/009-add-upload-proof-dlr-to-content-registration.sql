-- Add upload_proof_dlr column to content_registration_index
-- Links content registrations to their upload proofs
-- Epic: Duplicate Detection & Content Registrar

ALTER TABLE content_registration_index
  ADD COLUMN IF NOT EXISTS upload_proof_dlr TEXT;

-- Create index for upload_proof_dlr queries
CREATE INDEX IF NOT EXISTS idx_content_registration_upload_proof_dlr 
  ON content_registration_index(upload_proof_dlr);

-- Add comment for documentation
COMMENT ON COLUMN content_registration_index.upload_proof_dlr IS 
  'Reference to upload proof DLR ID. Links content registration to its proof-of-upload credential.';




