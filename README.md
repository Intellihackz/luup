# luuprs

Deploy mini agents for your defi tasks. A luuper is a named, ownable unit that
watches a condition and runs your defi workflows the moment it's met: swap,
repay before liquidation, top up a position, rotate yield, with chained
actions across multiple chains.

## Layout

- `apps/web` — Next.js frontend (wallet connect, luuper creation, dashboard)
- `apps/keeper` — Node service that polls luuper conditions and executes actions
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
