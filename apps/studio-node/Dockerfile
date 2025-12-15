FROM node:20-alpine AS builder

WORKDIR /app

# Install build tools for native modules
RUN apk add --no-cache git python3 make g++
RUN corepack enable pnpm

# Copy workspace config
COPY open-verifiable-engine/pnpm-workspace.yaml open-verifiable-engine/package.json open-verifiable-engine/pnpm-lock.yaml* ./open-verifiable-engine/
COPY open-verifiable-engine/tsconfig.base.json ./open-verifiable-engine/

# Copy only workspace packages (published deps come from npm)
COPY open-verifiable-engine/packages/ove-studio-client ./open-verifiable-engine/packages/ove-studio-client/
COPY open-verifiable-engine/packages/ove-vault-config ./open-verifiable-engine/packages/ove-vault-config/
COPY open-verifiable-engine/apps/studio-node ./open-verifiable-engine/apps/studio-node/

# Install dependencies (published packages fetched from npm)
WORKDIR /app/open-verifiable-engine
ENV CI=true
RUN pnpm install --frozen-lockfile || pnpm install

# Build workspace packages only
RUN pnpm --filter @ove/vault-config build && \
    pnpm --filter @ove/studio-client build && \
    pnpm --filter @ove/studio-node build

# Prune dev dependencies
RUN rm -rf node_modules apps/*/node_modules packages/*/node_modules
RUN NODE_ENV=production pnpm install --prod --frozen-lockfile || pnpm install --prod

# Production stage
FROM node:20-alpine

WORKDIR /app

# Copy the entire built workspace
COPY --from=builder /app/open-verifiable-engine ./

WORKDIR /app/apps/studio-node

EXPOSE 3004
CMD ["node", "dist/index.js"]
