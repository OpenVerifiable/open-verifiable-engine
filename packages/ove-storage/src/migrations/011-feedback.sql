-- Feedback Table
-- Stores user feedback with multi-tenant support and RLS
-- Epic: User Feedback Collection System

CREATE TABLE IF NOT EXISTS feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(255) REFERENCES tenants(id),
  entity_id TEXT,  -- DID of the user/entity providing feedback (optional)
  controller_user_id TEXT,  -- Logto user ID (optional, for anonymous feedback)
  type VARCHAR(50) NOT NULL CHECK (type IN ('bug', 'feature', 'general', 'verification')),
  category VARCHAR(100),  -- e.g., 'c2pa', 'upload', 'verification', 'ui', 'api'
  title TEXT NOT NULL,
  description TEXT,
  status VARCHAR(20) DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  priority VARCHAR(20) DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  metadata JSONB DEFAULT '{}'::jsonb,  -- Additional context (assetHash, verificationId, survey responses, etc.)
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable Row-Level Security for tenant isolation
ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only see feedback from their tenant or feedback they created
DROP POLICY IF EXISTS feedback_tenant_isolation ON feedback;
CREATE POLICY feedback_tenant_isolation ON feedback
  USING (
    tenant_id = current_setting('app.current_tenant_id', true) OR
    controller_user_id = current_setting('app.current_user_id', true) OR
    tenant_id IS NULL  -- Allow legacy/anonymous feedback without tenant_id
  )
  WITH CHECK (
    tenant_id = current_setting('app.current_tenant_id', true) OR
    controller_user_id = current_setting('app.current_user_id', true) OR
    tenant_id IS NULL  -- Allow creating feedback without tenant_id (anonymous)
  );

-- Indexes for efficient querying
CREATE INDEX IF NOT EXISTS idx_feedback_tenant_id ON feedback(tenant_id);
CREATE INDEX IF NOT EXISTS idx_feedback_entity_id ON feedback(entity_id);
CREATE INDEX IF NOT EXISTS idx_feedback_controller_user_id ON feedback(controller_user_id);
CREATE INDEX IF NOT EXISTS idx_feedback_status ON feedback(status);
CREATE INDEX IF NOT EXISTS idx_feedback_type ON feedback(type);
CREATE INDEX IF NOT EXISTS idx_feedback_created_at ON feedback(created_at DESC);

-- Updated_at trigger
DROP TRIGGER IF EXISTS update_feedback_modtime ON feedback;
CREATE TRIGGER update_feedback_modtime
  BEFORE UPDATE ON feedback
  FOR EACH ROW
  EXECUTE FUNCTION update_modified_column();



