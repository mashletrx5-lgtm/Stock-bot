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
    logger.error({ err }, "Failed to fetch Blox Fruits stock — will retry next poll");
    return;
  }

  for (const dealer of dealers) {
    const signature = stockSignature(dealer.items);
    const channelId = channelIdByDealer[dealer.dealer];

    // DB read — wrap so a transient connection error skips this dealer
    // without crashing the process or the remaining dealers.
    let existing: { signature: string } | undefined;
    try {
      const [row] = await db
        .select()
        .from(bloxFruitsStockStateTable)
        .where(eq(bloxFruitsStockStateTable.dealer, dealer.dealer));
      existing = row;
    } catch (err) {
      logger.error(
        { err, dealer: dealer.dealer },
        "DB read failed during stock check — skipping dealer this poll",
      );
      continue;
    }

    if (existing && existing.signature === signature) {
      continue;
    }

    try {
      await postStockUpdate(channelId, botToken, dealer);
    } catch (err) {
      logger.error(
        { err, dealer: dealer.dealer },
        "Failed to post stock update to Discord — will retry next poll",
      );
      // Do NOT save the signature — retry next poll.
      continue;
    }

    // DB write — wrap separately so a failed write doesn't cause a duplicate
    // post on the next poll. If the write fails we log and accept that the
    // next poll will re-check; it may post again, but that is safer than
    // crashing the process entirely.
    try {
      await db
        .insert(bloxFruitsStockStateTable)
        .values({ dealer: dealer.dealer, signature, items: dealer.items })
        .onConflictDoUpdate({
          target: bloxFruitsStockStateTable.dealer,
          set: { signature, items: dealer.items },
        });
    } catch (err) {
      logger.error(
        { err, dealer: dealer.dealer },
        "DB write failed after posting stock update — signature not saved, will retry next poll",
      );
    }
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
