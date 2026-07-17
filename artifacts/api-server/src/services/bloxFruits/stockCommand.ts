import { db, bloxFruitsStockStateTable } from "@workspace/db";
import { AttachmentBuilder, type Client } from "discord.js";
import { logger } from "../../lib/logger";
import { getDiscordClient } from "./discordClient";
import { STOCK_REPLY_CAPTION } from "./discord";
import { renderStockImage } from "./renderStockImage";
import type { BloxFruitsDealer, BloxFruitsDealerStock } from "./types";

const COMMAND = "!stock";

const DEALER_ORDER: BloxFruitsDealer[] = ["normal", "mirage"];

async function loadCachedStock(): Promise<BloxFruitsDealerStock[]> {
  const rows = await db.select().from(bloxFruitsStockStateTable);
  const byDealer = new Map(rows.map((row) => [row.dealer, row]));

  return DEALER_ORDER.filter((dealer) => byDealer.has(dealer)).map(
    (dealer) => {
      const row = byDealer.get(dealer)!;
      return {
        dealer,
        label: dealer,
        items: row.items,
        countdownSeconds: null,
      };
    },
  );
}

function registerListener(client: Client, commandChannelId: string): void {
  client.on("messageCreate", (message) => {
    void (async () => {
      if (message.author.bot) return;
      if (message.channelId !== commandChannelId) return;
      if (message.content.trim().toLowerCase() !== COMMAND) return;

      const dealers = await loadCachedStock();

      if (dealers.length === 0) {
        await message.reply(
          "لا يوجد مخزون متوفر حالياً، حاول مرة أخرى بعد قليل.",
        );
        return;
      }

      const imageBuffer = await renderStockImage(dealers);
      const attachment = new AttachmentBuilder(imageBuffer, {
        name: "blox-fruits-stock.png",
      });

      await message.reply({
        content: STOCK_REPLY_CAPTION,
        files: [attachment],
      });

      logger.info(
        { requestedBy: message.author.id },
        "Replied to !stock command",
      );
    })().catch((err) => {
      logger.error({ err }, "Failed to handle !stock command");
    });
  });

  logger.info({ commandChannelId }, "Registered !stock command listener");
}

export function registerStockCommand(
  botToken: string,
  commandChannelId: string,
): void {
  getDiscordClient(botToken)
    .then((client) => {
      registerListener(client, commandChannelId);
    })
    .catch((err) => {
      logger.error(
        { err },
        "Could not register !stock command -- Discord Gateway connection failed",
      );
    });
}
