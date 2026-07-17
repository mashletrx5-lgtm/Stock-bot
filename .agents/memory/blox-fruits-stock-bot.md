---
name: Blox Fruits stock bot
description: How the api-server posts Discord alerts (as images) when Blox Fruits dealer stock resets, and the caveats of its data source and font/asset choices.
---

## Data source
Blox Fruits (Roblox) has no official public API for live dealer stock — it only exists inside the running game.
The bot scrapes https://fruityblox.com/stock (a third-party community tracker), parsing `<section>` blocks
headed "Normal"/"Mirage" via cheerio, using `<a href="/items/...">` cards for name + Beli price.

**Why:** every dedicated "Blox Fruits stock API" tried (e.g. blox-fruits-api.onrender.com/api/bloxfruits/stock)
returned empty/broken responses, so a community tracker page had to be scraped instead.

**Caveat — verify a scrape source is actually LIVE before trusting it:** an earlier revision scraped
bloxfruitstradingcalculator.net/stock/, which looked like a live tracker (had a ticking countdown) but was
actually a static WordPress page whose content had been frozen since it was published/last-modified — the fruit
list never changed, no matter when it was fetched. This produced two symptoms that looked unrelated at first:
wrong/stale fruit names, and the reset-detection signature never changing (so no auto-post ever fired). Before
adopting or debugging a scrape source, check its HTTP response `cache-control` header and/or its
`wp-json/wp/v2/pages/<id>` (if WordPress) `modified` timestamp, or just re-fetch it twice a minute apart and
diff the output — a `cache-control: s-maxage=<N>` with a low N (fruityblox.com uses ~19s) is a good sign of a
genuinely revalidating live page.

**Rarity is not scraped** — fruityblox.com labels fruits by "type" (Natural/Elemental/Beast), not rarity tier.
Rarity is a fixed per-fruit game property that never changes, so it's looked up from a static local map
(`fruitRarity.ts`, sourced from the Blox Fruits Fandom wiki's rarity categories) instead of trusting whatever
label the scrape source happens to show.

## Architecture
- Polls every 60s from `artifacts/api-server/src/services/bloxFruits/stockBot.ts`, started from `src/index.ts`
  after `app.listen`.
- Change detection: a signature (sorted `name:rarity` pairs) per dealer, persisted in Postgres
  (`blox_fruits_stock_state` table) so restarts don't cause duplicate or missed posts.
- Uses a persistent discord.js Gateway client (not plain REST) because the bot both posts stock updates and
  listens for a `!stock` text command — REST alone can't receive messages. Requires the privileged "Message
  Content Intent" enabled in the Discord Developer Portal, or the `!stock` listener silently fails to register
  (logged as an error, not a crash).
- Stock updates and `!stock` replies are rendered as a single PNG image (via `renderStockImage.ts`, using
  `@napi-rs/canvas`) and sent as a file attachment — not a Discord embed.

## Image rendering (@napi-rs/canvas)
- [Font sourcing for Node canvas libs](canvas-font-sourcing.md) — Google Fonts' GitHub repo often only ships
  variable fonts for popular families; had to pick families with true static Bold/Regular files instead.
- Arabic text renders correctly (proper shaping + RTL) in `@napi-rs/canvas` using `ctx.direction = "rtl"` plus
  a real Arabic font (Amiri Bold/Regular) — no need for the old "Mathematical Bold Unicode" character hack that
  earlier revisions used to fake bold styling in embed text; a rendered image can just use real bold font weight.
- Fruit artwork was sourced from the Blox Fruits Fandom wiki via its MediaWiki API
  (`action=query&list=categorymembers&cmtitle=Category:Blox Fruits by Price` to get the fruit list, then
  `prop=pageimages&piprop=original` to get each fruit's image URL) — downloaded once into
  `artifacts/api-server/src/assets/fruits/` with a `manifest.json` mapping fruit name → filename.
- Static assets (fonts, fruit images) referenced by runtime code must be copied into `dist/` during the esbuild
  build step (esbuild only bundles imported JS/TS, not arbitrary files); paths are resolved at runtime relative
  to the running bundle's own file location via `import.meta.url`, not `process.cwd()`.
- `@napi-rs/canvas` must be added to the esbuild `external` list (native binary module) alongside the existing
  `canvas` entry, or the build will try to bundle its native binding and fail/misbehave.

## Config
- `DISCORD_BOT_TOKEN` (secret), `DISCORD_NORMAL_STOCK_CHANNEL_ID`, `DISCORD_MIRAGE_STOCK_CHANNEL_ID`,
  `DISCORD_STOCK_COMMAND_CHANNEL_ID` (shared env vars, non-secret).
- Bot logs a warning and stays disabled (no crash) if the token is missing; Gateway/shard errors are caught
  explicitly (`shardError` listener) instead of being allowed to throw uncaught and kill the process.
