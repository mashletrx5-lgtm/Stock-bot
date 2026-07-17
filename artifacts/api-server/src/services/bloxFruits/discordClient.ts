import { ActivityType, Client, GatewayIntentBits, Partials } from "discord.js";
import { logger } from "../../lib/logger";

let client: Client | undefined;
let readyPromise: Promise<Client> | undefined;

/**
 * Lazily creates and logs in a single shared discord.js client for the whole
 * Blox Fruits bot feature (both posting stock updates and listening for the
 * !stock command need a live Gateway connection).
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
    client!.once("error", (err) => {
      logger.error({ err }, "Discord client error");
      reject(err);
    });
    // Gateway-level connection failures (e.g. a privileged intent that
    // hasn't been enabled for this bot in the Developer Portal) surface as
    // "shardError", not "error". Without a listener here it becomes an
    // uncaught exception that crashes the whole server.
    client!.once("shardError", (err) => {
      logger.error(
        { err },
        "Discord Gateway shard error -- if this says 'disallowed intents', " +
          "enable 'MESSAGE CONTENT INTENT' for this bot in the Discord " +
          "Developer Portal (Bot tab -> Privileged Gateway Intents)",
      );
      reject(err);
    });
    client!.login(botToken).catch(reject);
  });

  readyPromise.catch(() => {
    // Reset so a future call (e.g. after the user fixes portal settings and
    // the process restarts) can retry cleanly; also prevents this rejection
    // from being reported as unhandled.
    readyPromise = undefined;
  });

  return readyPromise;
}
