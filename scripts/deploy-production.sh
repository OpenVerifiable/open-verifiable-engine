#!/usr/bin/env bash
set -euo pipefail
# Deploy helper: build image, run compose, wait for /health
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
docker compose -f docker-compose.production.yml build
docker compose -f docker-compose.production.yml up -d c2pa-server
for i in $(seq 1 30); do
  if curl -sf "http://127.0.0.1:${PORT:-3000}/health" >/dev/null; then
    echo "health ok"
    exit 0
  fi
  sleep 1
done
echo "health check failed" >&2
exit 1
