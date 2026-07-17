import { AttachmentBuilder } from "discord.js";
import { logger } from "../../lib/logger";
import { getDiscordClient } from "./discordClient";
import { renderStockImage } from "./renderStockImage";
import type { BloxFruitsDealer, BloxFruitsDealerStock } from "./types";

// Display labels shown above the rendered stock image. Fruit names, prices,
// and rarities are intentionally left untouched per product requirements.
const DEALER_UPDATE_CAPTIONS: Record<BloxFruitsDealer, string> = {
  normal: "👒 **Normal stock** / <@&1527023154994614332> ",
  mirage: "👒 **Mirage stock** /<@&1527023237379133552> ",
};

const STOCK_REPLY_CAPTION = "**Current Stock**";

export async function postStockUpdate(
  channelId: string,
  botToken: string,
  stock: BloxFruitsDealerStock,
): Promise<void> {
  const client = await getDiscordClient(botToken);
  const channel = await client.channels.fetch(channelId);

  if (!channel || !channel.isTextBased() || !("send" in channel)) {
    throw new Error(`Channel ${channelId} is not a sendable text channel`);
  }

  const imageBuffer = await renderStockImage([stock]);
  const attachment = new AttachmentBuilder(imageBuffer, {
    name: `blox-fruits-${stock.dealer}-stock.png`,
  });

  await channel.send({
    content: DEALER_UPDATE_CAPTIONS[stock.dealer],
    files: [attachment],
  });

  logger.info(
    { dealer: stock.dealer, channelId, items: stock.items.length },
    "Posted Blox Fruits stock update to Discord",
  );
}

export { STOCK_REPLY_CAPTION };
