# Blox Fruits Stock Bot

A Discord bot that tracks live Blox Fruits dealer stock (Normal & Mirage), posts stock updates as rendered images to Discord channels, and responds to `!stock` commands with the current stock image.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm --filter @workspace/status-page run dev` — run the status page frontend (port 18297)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string (pre-provisioned)

## Required Secrets / Env Vars

- `DISCORD_BOT_TOKEN` — Discord bot token (secret)
- `DISCORD_NORMAL_STOCK_CHANNEL_ID` — channel ID for normal dealer stock posts
- `DISCORD_MIRAGE_STOCK_CHANNEL_ID` — channel ID for mirage dealer stock posts
- `DISCORD_STOCK_COMMAND_CHANNEL_ID` — channel ID where `!stock` command is listened to
- Bot only starts in `NODE_ENV=production` (deployed), not in dev, to avoid duplicate Discord connections

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM (`blox_fruits_stock_state` table)
- Validation: Zod (`zod/v4`), `drizzle-zod`
- Discord: discord.js 14 (Gateway client for both posting and listening)
- Image rendering: `@napi-rs/canvas` with Poppins + Amiri fonts
- Stock scraping: cheerio → fruityblox.com/stock (revalidates ~19s)
- Frontend: React + Vite (status page at `/`)
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/api-server/src/services/bloxFruits/` — all bot logic (scraping, rendering, Discord, polling)
- `artifacts/api-server/src/assets/fonts/` — Poppins + Amiri TTF files
- `artifacts/api-server/src/assets/fruits/` — fruit images + manifest.json
- `lib/db/src/schema/bloxFruitsStock.ts` — DB schema (one row per dealer, tracks signature + items)
- `artifacts/status-page/` — simple React status frontend

## Architecture decisions

- Bot only runs in `NODE_ENV=production` to ensure a single Discord Gateway connection (dev + prod sharing the same token would cause duplicate posts).
- Stock change detection uses a sorted `name:rarity` signature per dealer, persisted in Postgres — restarts never cause duplicate or missed posts.
- Scrapes `fruityblox.com/stock` (not an official API; Blox Fruits stock only exists in-game). `cache-control: s-maxage=19` confirms it's live.
- Rarity is looked up from a static local map (`fruitRarity.ts`), not scraped — it's a fixed per-fruit property.
- Stock images rendered server-side as PNG via `@napi-rs/canvas`, sent as Discord file attachments.
- Discord client uses Gateway (not REST-only) because it needs to both post messages and receive `!stock` commands — requires "Message Content Intent" enabled in Discord Developer Portal.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Always verify a scrape source is actually live before trusting it (check `cache-control` header or diff two fetches a minute apart).
- `@napi-rs/canvas` must be in esbuild's `external` list or the native binary bundling will fail.
- Static assets (fonts, fruit images) are copied to `dist/assets/` by `build.mjs` — esbuild doesn't bundle non-JS files.
- Google Fonts often only ships variable fonts; use families with real static Bold/Regular files (Poppins, Amiri).

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
- Memory files: `.agents/memory/blox-fruits-stock-bot.md`, `.agents/memory/canvas-font-sourcing.md`
