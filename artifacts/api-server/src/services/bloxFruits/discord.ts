import { AttachmentBuilder } from "discord.js";
import { logger } from "../../lib/logger";
import { getDiscordClient } from "./discordClient";
import { renderStockImage } from "./renderStockImage";
import type { BloxFruitsDealer, BloxFruitsDealerStock } from "./types";

// Role IDs that trigger the stock/mirage announcements.
const DEALER_ROLE_IDS: Record<BloxFruitsDealer, string> = {
  normal: "1527023154994614332",
  mirage: "1527023237379133552",
};

const DEALER_LABELS: Record<BloxFruitsDealer, string> = {
  normal: "Normal Stock",
  mirage: "Mirage Stock",
};

// Fruits that have a dedicated role mention. Any fruit NOT in this map is silently ignored.
// Keys must be lowercase for case-insensitive matching.
const FRUIT_ROLE_MAP: Record<string, string> = {
  quake:    "1526930360930140231",
  love:     "1526930313899540481",
  spider:   "1526930271285280949",
  sound:    "1526930232630575206",
  phoenix:  "1526930199147577425",
  creation: "1526930156738838728",
  blizzard: "1526930116964384899",
  buddha:   "1526930079249203282",
  portal:   "1526930042595315862",
  shadow:   "1526930003181441044",
  spirit:   "1526929963360456755",
  mammoth:  "1526929875959808010",
  gravity:  "1526929833530097715",
  "t-rex":  "1526929797933174874",
  pain:     "1526929759475466271",
  dough:    "1526929724797091890",
  venom:    "1526929685722959973",
  lightning:"1526929653183287388",
  tiger:    "1526929622049230858",
  gas:      "1526929594001657916",
  yeti:     "1526929562888568842",
  control:  "1526929531833815140",
  kitsune:  "1526929495033118832",
};

/**
 * Returns role mention strings for every fruit in stock that has a mapped role.
 * Fruits without a mapping are ignored.
 */
function fruitRoleMentions(items: { name: string }[]): string[] {
  return items
    .map((item) => {
      const roleId = FRUIT_ROLE_MAP[item.name.toLowerCase()];
      return roleId ? `<@&${roleId}>` : null;
    })
    .filter((mention): mention is string => mention !== null);
}

/**
 * Builds the message content string for a stock update post.
 *
 * Required format (always includes the reset timestamp):
 *   Normal Stock / <@&ROLE> / <t:TIMESTAMP:R>
 *   -# <fruit role mentions>   ← only when matching fruits are in stock
 *
 * TIMESTAMP is the absolute Unix timestamp (seconds) of the next scheduled
 * stock rotation, computed from the game's known 4h/2h UTC-aligned schedule.
 * Discord renders it as a live relative countdown ("in 3 hours 42 minutes").
 */
function buildStockMessage(stock: BloxFruitsDealerStock): string {
  const dealerRole = `<@&${DEALER_ROLE_IDS[stock.dealer]}>`;
  const label = DEALER_LABELS[stock.dealer];

  // nextResetAt is always set by the scraper using computeNextResetUnixSeconds.
  // The type allows null only for legacy compatibility (e.g. cached DB rows
  // written before this field existed); in practice it will always be present
  // for live posts.
  const timestampPart =
    stock.nextResetAt != null ? ` / <t:${stock.nextResetAt}:R>` : "";

  const line1 = `${label} / ${dealerRole}${timestampPart}`;

  const roleMentions = fruitRoleMentions(stock.items);
  if (roleMentions.length === 0) {
    return line1;
  }

  const line2 = `-# ${roleMentions.join(" / ")}`;
  return `${line1}\n${line2}`;
}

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

  const content = buildStockMessage(stock);

  const message = await channel.send({ content, files: [attachment] });

  await message.react("FR9_win:1527841907982602451");
  await message.react("lose:1527841410034696224");

  logger.info(
    { dealer: stock.dealer, channelId, items: stock.items.length },
    "Posted Blox Fruits stock update to Discord",
  );
}

export const STOCK_REPLY_CAPTION = "**Current Stock**";
