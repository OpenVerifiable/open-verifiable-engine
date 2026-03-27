# Production monitoring

- **Liveness:** `GET /health` — process up, JSON status.
- **Deep check:** `GET /health/deep` — signer certificate chain length (30s cache).
- **Docker:** `HEALTHCHECK` in `Dockerfile` curls `/health` every 30s.
- **External:** Point UptimeRobot, Uptime Kuma, or similar at `/health` behind TLS.

Log shipping: set `OVE_REQUEST_LOG_PATH` to append structured JSON lines per response (stdout also receives JSON via Fastify logger).
