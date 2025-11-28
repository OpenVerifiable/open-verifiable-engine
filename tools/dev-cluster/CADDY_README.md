# Caddy Service Mesh Configuration

## Overview

The development cluster uses Caddy as a reverse proxy to expose services with proper routing and TLS (future).

## Public Endpoints (Port 80)

Accessible from outside the cluster:

- **http://put.localhost** → Frontend (PUT Web UI on host:5173)
- **http://api.localhost** → API Server (server-cloud on host:3000)
- **http://admin.localhost** → Logto Admin Console (logto:3002)

## Internal Endpoints (Port 8080)

Only accessible within the Docker network:

- **/studio/** → Cheqd Studio (studio:3000)
- **/s3/** → SeaweedFS S3 (s3:8333)
- **/postgres/** → PostgreSQL (postgres:5432)

## Caddy Admin API (Port 2019)

For dynamic configuration and health checks:

- **http://localhost:2019/config/** - View/update config
- **http://localhost:2019/reverse_proxy/upstreams** - Upstream status

## Configuration Modes

### Development (Current)
```json
{
  "apps": {
    "http": {
      "servers": {
        "public": {
          "listen": [":80"],
          "routes": [...]
        },
        "internal": {
          "listen": [":8080"],
          "routes": [...]
        }
      }
    }
  }
}
```

### Production (Future)
Add to `caddy.json`:
```json
"tls": {
  "automation": {
    "policies": [
      {
        "subjects": ["put.example.com", "api.example.com"],
        "issuers": [{ "module": "acme" }]
      }
    ]
  }
}
```

## Usage

### Start Cluster with Caddy
```bash
pnpm cluster:up
```

### Access Services
- Frontend: http://put.localhost
- API: http://api.localhost
- API Docs: http://api.localhost/docs
- Logto Admin: http://admin.localhost

### View Caddy Logs
```bash
docker logs -f dev-cluster-caddy-1
```

### Reload Caddy Config
```bash
docker exec dev-cluster-caddy-1 caddy reload --config /etc/caddy/caddy.json
```

## Security Notes

- **Development**: All traffic on port 80 (HTTP)
- **Production**: Use TLS termination, add rate limiting, enable access logs
- **Internal Services**: Studio, S3, Postgres only exposed on port 8080 (cluster-only)



