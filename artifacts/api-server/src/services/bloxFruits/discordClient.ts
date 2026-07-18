import { ActivityType, Client, GatewayIntentBits, Partials } from "discord.js";
import { logger } from "../../lib/logger";

let client: Client | undefined;
let readyPromise: Promise<Client> | undefined;

/**
 * Lazily creates and logs in a single shared discord.js client for the whole
 * Blox Fruits bot feature (both posting stock updates and listening for the
 * !stock command need a live Gateway connection).
 *
 * Resilience design:
 * - Persistent `on("shardError")` and `on("error")` listeners are attached
 *   immediately so any network blip during normal operation is logged instead
 *   of becoming an unhandled EventEmitter error that crashes the process.
 * - discord.js v14 reconnects the shard automatically after a shardError; we
 *   must not destroy or re-login the client — just let it recover.
 * - Login failures (e.g. invalid token) still reject the promise via the
 *   `client.login().catch(reject)` path so the caller can log and skip.
 *
 * Note: reading message content for the !stock command requires the
 * "Message Content Intent" to be enabled for this bot in the Discord
 * Developer Portal (Bot tab -> Privileged Gateway Intents), otherwise
 * incoming message content arrives empty.
 */
export function getDiscordClient(botToken: string): Promise<Client> {
  if (readyPromise) {
    return readyPromise;
  }

  client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
    ],
    partials: [Partials.Channel],
  });

  // ── Persistent error handlers ──────────────────────────────────────────
  // These must be attached BEFORE login() so they are active for the entire
  // lifetime of the client, not just during the login phase.
  //
  // discord.js emits "shardError" for WebSocket-level errors throughout the
  // connection's lifetime. Without a listener this becomes an unhandled
  // EventEmitter error and crashes the Node.js process.
  // discord.js will automatically attempt to reconnect the shard; we just
  // log and let it do so.
  client.on("shardError", (err) => {
    logger.error(
      { err },
      "Discord Gateway shard error — discord.js will auto-reconnect. " +
        "If this says 'disallowed intents', enable MESSAGE CONTENT INTENT " +
        "in the Discord Developer Portal (Bot tab → Privileged Gateway Intents).",
    );
  });

  client.on("error", (err) => {
    logger.error({ err }, "Discord client error");
  });

  // Log every successful reconnection so we have an audit trail.
  client.on("shardReady", (shardId) => {
    logger.info({ shardId }, "Discord Gateway shard ready / reconnected");
  });

  // ── Login + ready promise ───────────────────────────────────────────────
  readyPromise = new Promise((resolve, reject) => {
    client!.once("clientReady", (readyClient) => {
      readyClient.user.setPresence({
        activities: [{ name: "FR9 MADE", type: ActivityType.Custom }],
        status: "online",
      });
      logger.info(
        { user: readyClient.user.tag },
        "Discord bot connected to the Gateway",
      );
      resolve(readyClient);
    });

    // login() only rejects on hard failures (invalid token, network
    // unreachable at startup). Runtime errors are handled by shardError above.
    client!.login(botToken).catch((err: unknown) => {
      logger.error({ err }, "Discord login failed");
      reject(err as Error);
    });
  });

  readyPromise.catch(() => {
    // Reset so the next call can retry (e.g. after fixing a bad token and
    // restarting). Prevents the rejection being reported as unhandled.
    readyPromise = undefined;
  });

  return readyPromise;
}
