# ADR 086: PUT Public Hosting Architecture

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team, Founder

## Context

PUT (Public Utility Tool) is defined as the C2PA Level 1 conforming product (ADR-049). To serve as a public utility and demonstrate OVE capability, PUT must be publicly hosted and accessible.

Current state:
- `apps/put-web` exists as a reference implementation
- No public hosting infrastructure
- No SLA or uptime commitments
- No monitoring or observability
- No deployment automation

The C2PA conformance strategy (ADR-045) requires PUT to be operational and accessible. Additionally, PUT serves as a public utility demonstrating OVE's capability to newsroom buyers and the broader community.

## Decision

We will host PUT as a public utility with the following architecture:

### Hosting Architecture

**Domain:**
- Frontend: `put.openverifiable.org`
- API (optional): `api.put.openverifiable.org`

**Infrastructure:**
- **Frontend**: Vercel (static hosting, edge functions)
  - Rationale: Fast global CDN, automatic deployments, free tier sufficient
  - Build: Vite build from `apps/put-web`
  - Deployment: Automatic on push to main branch

- **Backend** (if needed): Railway or Fly.io
  - Rationale: Simple deployment, reasonable pricing, good DX
  - Service: Minimal REST API from `apps/server-cloud` (optional)
  - Database: PostgreSQL (if needed for state)

**Monitoring:**
- Uptime monitoring: UptimeRobot or similar (free tier)
- Error tracking: Sentry (free tier)
- Analytics: Plausible or similar (privacy-respecting)

### Service Level

**Uptime Target:**
- 99%+ uptime (public utility standard)
- Monitoring and alerting for downtime
- Status page (optional, for transparency)

**Free Tier:**
- Public verification: Unlimited, rate-limited (100 req/min per IP)
- Upload/signing: Rate-limited (10 req/hour per IP)
- No authentication required for verification
- Authentication required for signing (future)

**Rate Limiting:**
- Verification: 100 requests/minute per IP
- Upload/signing: 10 requests/hour per IP
- Purpose: Prevent abuse, maintain service availability

### Deployment Strategy

**Automated Deployments:**
- Frontend: Vercel auto-deploy on push to `main`
- Backend: Railway/Fly.io auto-deploy on push to `main`
- CI/CD: GitHub Actions for testing before deployment

**Environment Management:**
- Production: `put.openverifiable.org`
- Staging: `staging.put.openverifiable.org` (optional)
- Development: Local only

**Configuration:**
- Environment variables for API keys, certificates
- Secrets management: GitHub Secrets or Vercel Secrets
- Certificate management: Automatic (Vercel handles SSL)

### Security Considerations

**Key Management:**
- Signing keys: HashiCorp Vault (per ADR-046)
- Certificate storage: Secure environment variables
- Access controls: Minimal access, audit logging

**Rate Limiting:**
- Prevents abuse and DoS
- Protects service availability
- Fair usage for all users

**Monitoring:**
- Error tracking for security issues
- Uptime monitoring for availability
- Logging for audit (minimal PII)

## Rationale

### Why Public Hosting

1. **Conformance Requirement**: PUT must be operational for C2PA conformance
2. **Public Utility**: Demonstrates OVE capability to community
3. **Credibility**: Public hosting proves operational capability
4. **Community Value**: Free verification tool for content creators
5. **Strategic**: Shows newsroom buyers that OVE works

### Why Vercel + Railway/Fly.io

1. **Simplicity**: Easy deployment, minimal ops overhead
2. **Cost**: Free/low-cost tiers sufficient for public utility
3. **Performance**: Fast global CDN (Vercel), low latency
4. **Developer Experience**: Good DX, automatic deployments
5. **Scalability**: Can scale if needed (paid tiers)

### Why 99%+ Uptime

1. **Public Utility Standard**: Users expect reliable service
2. **Credibility**: Downtime hurts OVE's reputation
3. **Conformance**: Operational service required for conformance
4. **Monitoring**: Uptime monitoring ensures visibility

### Alternatives Considered

1. **Self-Hosted** (Rejected):
   - Higher ops overhead
   - Requires infrastructure management
   - More expensive at scale

2. **AWS/GCP/Azure** (Rejected):
   - More complex setup
   - Higher cost for simple use case
   - Overkill for public utility

3. **No Public Hosting** (Rejected):
   - Blocks C2PA conformance
   - Reduces community value
   - Hurts credibility

## Consequences

### Positive

- **Public Utility**: PUT accessible to all users
- **Credibility**: Operational service proves capability
- **Conformance**: Meets C2PA conformance requirements
- **Community Value**: Free verification tool
- **Strategic**: Demonstrates OVE to newsroom buyers

### Negative

- **Infrastructure Commitment**: Must maintain hosting
- **Cost**: Hosting costs (minimal with free tiers)
- **Maintenance**: Monitoring and updates required
- **Support**: Users may expect support (reference implementation only)

### Trade-offs

- **Cost vs. Value**: Trade hosting costs for credibility and community value
- **Simplicity vs. Features**: Trade complex infrastructure for simple hosting
- **Maintenance vs. Utility**: Trade maintenance effort for public utility value

## Implementation Notes

### Deployment Setup

**Vercel Configuration:**
```json
{
  "buildCommand": "cd apps/put-web && npm run build",
  "outputDirectory": "apps/put-web/dist",
  "framework": "vite"
}
```

**Railway/Fly.io Configuration:**
- Dockerfile or buildpack-based deployment
- Environment variables for configuration
- Database (if needed): Railway Postgres or Fly.io Postgres

### Monitoring Setup

**Uptime Monitoring:**
- UptimeRobot: Monitor `put.openverifiable.org` every 5 minutes
- Alert: Email/Slack on downtime

**Error Tracking:**
- Sentry: Track frontend and backend errors
- Alert: Email on critical errors

**Analytics:**
- Plausible: Privacy-respecting analytics
- Track: Page views, verification requests (no PII)

### Rate Limiting Implementation

**Frontend (Vercel):**
- Vercel Edge Functions for rate limiting
- IP-based rate limiting
- 100 req/min for verification, 10 req/hour for signing

**Backend (Railway/Fly.io):**
- Express/Fastify middleware for rate limiting
- `express-rate-limit` or similar
- IP-based rate limiting

## References

- ADR-049: PUT as C2PA Conforming Product Definition
- ADR-045: C2PA Level 1 Conformance Execution Strategy
- ADR-046: Production Key Management with HashiCorp Vault
- ADR-067: Monitoring & Observability Strategy
- ADR-085: Apps as Reference Implementations Policy
- OKR 2: Operate the PUT as a Public Utility


