# Build from the REPO ROOT: docker build -f apps/keeper/Dockerfile .
# Needed because this is an npm workspaces monorepo — apps/keeper depends on
# the local @luuup/chain-adapters, @luuup/db, @luuup/program packages, which
# only resolve correctly when npm installs from the root with the full
# workspace tree present.
FROM node:20-bullseye-slim

WORKDIR /app

# Install deps first (cached layer) — copy every workspace's package.json
# without their source, so this layer only invalidates on dependency changes.
COPY package.json package-lock.json ./
COPY apps/keeper/package.json apps/keeper/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/chain-adapters/package.json packages/chain-adapters/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/program/package.json packages/program/package.json
RUN npm ci --workspace=apps/keeper --workspace=packages/chain-adapters --workspace=packages/db --workspace=packages/program --include-workspace-root

# Now the actual source.
COPY tsconfig.base.json ./
COPY apps/keeper apps/keeper
COPY packages/chain-adapters packages/chain-adapters
COPY packages/db packages/db
COPY packages/program packages/program

WORKDIR /app/apps/keeper
# No --env-file: the platform (Azure App Settings / Container Apps secrets)
# injects real environment variables directly, unlike local dev's .env file.
CMD ["npx", "tsx", "src/index.ts"]
