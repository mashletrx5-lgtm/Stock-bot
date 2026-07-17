import { eq } from "drizzle-orm";
import { db, bloxFruitsStockStateTable } from "@workspace/db";
import { logger } from "../../lib/logger";
import { fetchBloxFruitsStock, stockSignature } from "./scrapeStock";
import { postStockUpdate } from "./discord";
import { registerStockCommand } from "./stockCommand";
import type { BloxFruitsDealer } from "./types";

const POLL_INTERVAL_MS = 60_000;

let pollTimer: ReturnType<typeof setInterval> | undefined;

async function checkForResets(
  botToken: string,
  channelIdByDealer: Record<BloxFruitsDealer, string>,
): Promise<void> {
  let dealers;
  try {
    dealers = await fetchBloxFruitsStock();
  } catch (err) {
    logger.error({ err }, "Failed to fetch Blox Fruits stock");
    return;
  }

  for (const dealer of dealers) {
    const signature = stockSignature(dealer.items);
    const channelId = channelIdByDealer[dealer.dealer];

    const [existing] = await db
      .select()
      .from(bloxFruitsStockStateTable)
      .where(eq(bloxFruitsStockStateTable.dealer, dealer.dealer));

    if (existing && existing.signature === signature) {
      continue;
    }

    try {
      await postStockUpdate(channelId, botToken, dealer);
    } catch (err) {
      logger.error(
        { err, dealer: dealer.dealer },
        "Failed to post Blox Fruits stock update to Discord",
      );
      // Don't persist the new signature -- retry next poll.
      continue;
    }

    await db
      .insert(bloxFruitsStockStateTable)
      .values({ dealer: dealer.dealer, signature, items: dealer.items })
      .onConflictDoUpdate({
        target: bloxFruitsStockStateTable.dealer,
        set: { signature, items: dealer.items },
      });
  }
}

export function startBloxFruitsStockBot(): void {
  const botToken = process.env["DISCORD_BOT_TOKEN"];
  const normalChannelId = process.env["DISCORD_NORMAL_STOCK_CHANNEL_ID"];
  const mirageChannelId = process.env["DISCORD_MIRAGE_STOCK_CHANNEL_ID"];
  const commandChannelId = process.env["DISCORD_STOCK_COMMAND_CHANNEL_ID"];

  if (!botToken || !normalChannelId || !mirageChannelId || !commandChannelId) {
    logger.warn(
      "Blox Fruits stock bot is disabled -- missing DISCORD_BOT_TOKEN, DISCORD_NORMAL_STOCK_CHANNEL_ID, DISCORD_MIRAGE_STOCK_CHANNEL_ID, or DISCORD_STOCK_COMMAND_CHANNEL_ID",
    );
    return;
  }

  if (pollTimer) {
    return;
  }

  const channelIdByDealer: Record<BloxFruitsDealer, string> = {
    normal: normalChannelId,
    mirage: mirageChannelId,
  };

  registerStockCommand(botToken, commandChannelId, channelIdByDealer);

  logger.info(
    { pollIntervalMs: POLL_INTERVAL_MS },
    "Starting Blox Fruits stock bot",
  );

  void checkForResets(botToken, channelIdByDealer);
  pollTimer = setInterval(() => {
    void checkForResets(botToken, channelIdByDealer);
  }, POLL_INTERVAL_MS);
}
