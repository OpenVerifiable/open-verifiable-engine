# Multi-stage Dockerfile for C2PA Minimal Server
# Production-ready deployment for C2PA Level 1 Generator Product

FROM node:20-alpine AS base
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

RUN pnpm install --frozen-lockfile --prod

# Stage 2: Build
FROM base AS builder
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json turbo.json ./
COPY packages/ ./packages/
RUN pnpm install --frozen-lockfile
RUN pnpm build

# Stage 3: Production
FROM node:20-alpine AS production

# Install production dependencies
RUN apk add --no-cache \
    tini \
    curl \
    ca-certificates

WORKDIR /app

# Copy built artifacts and production dependencies
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/packages/*/node_modules ./packages/
COPY --from=builder /app/packages/*/dist ./packages/
COPY --from=builder /app/packages/*/package.json ./packages/
COPY package.json pnpm-workspace.yaml ./
COPY server.ts ./

# Create non-root user
RUN addgroup -g 1001 -S ove && \
    adduser -S ove -u 1001 && \
    chown -R ove:ove /app

USER ove

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:${PORT:-3000}/health || exit 1

# Expose port
EXPOSE 3000

# Use tini for proper signal handling
ENTRYPOINT ["/sbin/tini", "--"]

# Start server
CMD ["node", "--loader", "tsx", "server.ts"]

