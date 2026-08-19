# luuup

Multichain platform for deploying autonomous agents that manage your defi positions. Solana is the first supported chain.

## Layout

- `apps/web` — Next.js frontend (wallet connect, agent creation, dashboard)
- `apps/keeper` — Node service that polls agent conditions and executes actions
- `packages/program` — Solana Anchor program (session/delegate authority)
- `packages/chain-adapters` — chain-agnostic adapter interface + Solana implementation
- `packages/db` — shared Drizzle schema/client

## Getting started

```bash
npm install
npm run dev:web       # http://localhost:3000
npm run dev:keeper
```

See each workspace's own README/`.env.example` for its specific setup.
