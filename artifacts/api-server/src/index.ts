import app from "./app";
import { logger } from "./lib/logger";
import { startBloxFruitsStockBot } from "./services/bloxFruits/stockBot";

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

  // Only hold a live Discord Gateway connection in the published deployment.
  // The dev workspace and the production deployment share the same
  // DISCORD_BOT_TOKEN, so if both connected at once, Discord would deliver
  // every event to both processes -- causing duplicate !stock replies and
  // duplicate stock posts. Running the bot only under NODE_ENV=production
  // (set by artifact.toml's [services.production.run.env]) keeps exactly
  // one instance logged in at a time.
  if (process.env["NODE_ENV"] === "production") {
    startBloxFruitsStockBot();
  } else {
    logger.info(
      "Blox Fruits stock bot disabled in this environment (NODE_ENV != production) -- the published deployment holds the live Discord connection",
    );
  }
});
