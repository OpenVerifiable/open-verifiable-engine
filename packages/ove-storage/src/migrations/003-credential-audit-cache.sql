-- Credential Audit Cache (Pointers Only)
-- Epic 2: Privacy-Preserving Audit Log
--
-- This table stores ONLY pointers to Cheqd DLR audit records.
-- NO duplicate data - Cheqd blockchain is source of truth.
-- Cache is for fast lookup only, always verify against Cheqd.

CREATE TABLE IF NOT EXISTS credential_audit_cache (
  audit_hash TEXT NOT NULL,
  cheqd_resource_id TEXT NOT NULL,
  issuer_did TEXT NOT NULL,
  status TEXT CHECK (status IN ('active', 'revoked')) DEFAULT 'active',
  cached_at TIMESTAMPTZ DEFAULT NOW(),
  
  PRIMARY KEY (audit_hash, issuer_did)
);

-- Indexes for fast lookup
CREATE INDEX IF NOT EXISTS idx_audit_cache_hash ON credential_audit_cache(audit_hash);
CREATE INDEX IF NOT EXISTS idx_audit_cache_issuer ON credential_audit_cache(issuer_did);
CREATE INDEX IF NOT EXISTS idx_audit_cache_status ON credential_audit_cache(status);
CREATE INDEX IF NOT EXISTS idx_audit_cache_cached_at ON credential_audit_cache(cached_at);

-- Cache invalidation: Delete entries older than 30 days
-- (They'll be re-fetched from Cheqd if needed)
CREATE OR REPLACE FUNCTION cleanup_audit_cache()
RETURNS void AS $$
BEGIN
  DELETE FROM credential_audit_cache
  WHERE cached_at < NOW() - INTERVAL '30 days';
END;
$$ LANGUAGE plpgsql;

-- Optional: Run cleanup daily (can be scheduled via cron)
-- SELECT cron.schedule('cleanup-audit-cache', '0 2 * * *', 'SELECT cleanup_audit_cache()');

COMMENT ON TABLE credential_audit_cache IS 
'Cache of pointers to Cheqd DLR audit records. Stores ONLY resource IDs for fast lookup. 
Cheqd blockchain is the source of truth - always verify against Cheqd for authoritative status.
Cache expires after 24 hours and is cleaned up after 30 days.';

COMMENT ON COLUMN credential_audit_cache.audit_hash IS 
'Privacy-preserving hash of credential (excludes PII like userId, tenantId)';

COMMENT ON COLUMN credential_audit_cache.cheqd_resource_id IS 
'Pointer to Cheqd DLR resource (source of truth)';

COMMENT ON COLUMN credential_audit_cache.status IS 
'Cached status (active/revoked). Always verify against Cheqd for authoritative status.';














