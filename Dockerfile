# Multi-stage Dockerfile for C2PA Minimal Server
# Production-ready deployment for C2PA Level 1 Generator Product
# Note: Using Debian-based image for @contentauth/c2pa-node compatibility

FROM node:20-slim AS base
WORKDIR /app
RUN npm install -g pnpm@10.23.0

# Stage 1: Dependencies
FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages/ove-c2pa/package.json ./packages/ove-c2pa/
COPY packages/ove-engine-core/package.json ./packages/ove-engine-core/
COPY packages/ove-hashicorp-vault/package.json ./packages/ove-hashicorp-vault/
COPY packages/ove-schemas/package.json ./packages/ove-schemas/
COPY packages/ove-cli/package.json ./packages/ove-cli/

# Skip prepare script (husky not needed in Docker)
RUN pnpm install --frozen-lockfile --prod --ignore-scripts

# Stage 2: Build
FROM base AS builder
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json turbo.json ./
COPY packages/ ./packages/
RUN pnpm install --frozen-lockfile
# Only build packages needed for the server (skip ove-cli which has optional dependencies)
RUN pnpm --filter @ove/c2pa build && \
    pnpm --filter @ove/engine-core build && \
    pnpm --filter @ove/hashicorp-vault build && \
    pnpm --filter @ove/schemas build || true

# Stage 3: Production
FROM node:20-slim AS production

# Install production dependencies and tsx for running TypeScript
RUN apt-get update && apt-get install -y \
    tini \
    curl \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/* && \
    npm install -g tsx@4.20.0

WORKDIR /app

# Copy built artifacts and production dependencies
COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages
COPY package.json pnpm-workspace.yaml ./
COPY server.ts ./
COPY src/ ./src/

# DIF OpenVerifiable community schemas (Trust Profile, flag registry, JSON schemas)
COPY credential-schemas/ ./credential-schemas/

# Public cert + encrypted private key only (no plaintext PEM in the image — C2PA Level 1 alignment).
# Plaintext examples/private_key.pk8.pem is for local dev only (mount ./examples in docker-compose.yml).
COPY examples/certificate.pem ./examples/certificate.pem
COPY examples/private_key.encrypted.json ./examples/private_key.encrypted.json

# Create non-root user
RUN groupadd --gid 1001 ove && \
    useradd --uid 1001 --gid ove --shell /bin/bash --create-home ove && \
    chown -R ove:ove /app

USER ove

# Note: Health check uses port 3000 by default. Override with docker-compose healthcheck config.
# The PORT env var is not available in HEALTHCHECK CMD at build time.
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD curl -f http://localhost:3000/health || exit 1

# Expose port
EXPOSE 3000

# Use tini for proper signal handling
ENTRYPOINT ["/usr/bin/tini", "--"]

# Start server with tsx
CMD ["tsx", "server.ts"]

