import app from "./app";
import { logger } from "./lib/logger";
import { startBloxFruitsStockBot } from "./services/bloxFruits/stockBot";

// ── Global crash guards ────────────────────────────────────────────────────
// These must be registered before any async work starts so that any exception
// or rejection that escapes its own try/catch does not silently kill the
// process. The bot should stay online through transient errors.
process.on("uncaughtException", (err) => {
  logger.error({ err }, "Uncaught exception — process continuing");
});
process.on("unhandledRejection", (reason) => {
  logger.error({ reason }, "Unhandled promise rejection — process continuing");
});

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  // Only hold a live Discord Gateway connection in the deployed (production)
  // instance. The dev workflow and the production deployment share the same
  // DISCORD_BOT_TOKEN. If both connected at the same time, Discord would
  // deliver every event to both processes — causing duplicate replies and
  // duplicate stock posts. NODE_ENV=production is set exclusively by
  // artifact.toml [services.production.run.env], so the dev workspace
  // (NODE_ENV=development) never starts a second client.
  if (process.env["NODE_ENV"] === "production") {
    startBloxFruitsStockBot();
  } else {
    logger.info(
      { NODE_ENV: process.env["NODE_ENV"] },
      "Discord bot not started — only runs under NODE_ENV=production (deployed instance). Open project will not cause duplicate replies.",
    );
  }
});
