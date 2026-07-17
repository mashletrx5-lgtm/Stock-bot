import * as cheerio from "cheerio";
import { logger } from "../../lib/logger";
import { lookupFruitRarity } from "./fruitRarity";
import type { BloxFruitsDealerStock } from "./types";

const STOCK_PAGE_URL = "https://fruityblox.com/stock";

const DEALER_LABELS: Record<"normal" | "mirage", string> = {
  normal: "Normal Dealer",
  mirage: "Mirage Dealer",
};

/**
 * Blox Fruits has no official public stock API -- the dealer inventory only
 * exists inside the live Roblox game. We track it by scraping a community
 * stock-tracker page (fruityblox.com) that server-renders its stock list and
 * revalidates every ~19s (confirmed via its `cache-control: s-maxage=19`
 * response header), so this reflects the live in-game dealer stock.
 *
 * NOTE: an earlier revision scraped bloxfruitstradingcalculator.net, which
 * turned out to be a static WordPress page frozen since 2026-04-22 (its
 * `stock` items never change) -- it looked live but was actually fake demo
 * content. If posts stop appearing or items look wrong again, verify the
 * source page's `cache-control`/`modified` metadata before assuming a bug in
 * this code -- confirm the *source* is actually live before debugging further.
 *
 * Rarity is not scraped from this page (it labels fruits by "type" --
 * Natural/Elemental/Beast -- not by rarity tier); it's looked up from the
 * static `fruitRarity` map instead, since rarity never changes per fruit.
 */
export async function fetchBloxFruitsStock(): Promise<
  BloxFruitsDealerStock[]
> {
  const res = await fetch(STOCK_PAGE_URL, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; BloxFruitsStockBot/1.0)" },
  });

  if (!res.ok) {
    throw new Error(
      `Stock source responded with ${res.status} ${res.statusText}`,
    );
  }

  const html = await res.text();
  const $ = cheerio.load(html);

  const dealers: BloxFruitsDealerStock[] = [];

  $("section").each((_i, section) => {
    const $section = $(section);
    const heading = $section.find("h2").first().text().trim();
    if (!/^normal$/i.test(heading) && !/^mirage$/i.test(heading)) return;

    const dealer: "normal" | "mirage" = /mirage/i.test(heading)
      ? "mirage"
      : "normal";

    const items = $section
      .find('a[href^="/items/"]')
      .map((_j, el) => {
        const $el = $(el);
        const name = $el.find("h3").first().text().trim();
        const beli = $el.find(".text-green-400").first().text().trim();
        return {
          name,
          rarity: lookupFruitRarity(name),
          price: beli ? `${beli} Beli` : "",
        };
      })
      .get()
      .filter((item) => item.name.length > 0);

    if (items.length > 0) {
      dealers.push({
        dealer,
        label: DEALER_LABELS[dealer],
        items,
        countdownSeconds: null,
      });
    }
  });

  if (dealers.length === 0) {
    logger.warn(
      { htmlLength: html.length },
      "Blox Fruits stock scrape returned no dealers -- source markup may have changed",
    );
  }

  return dealers;
}

export function stockSignature(items: { name: string; rarity: string }[]): string {
  return items
    .map((item) => `${item.name}:${item.rarity}`)
    .sort()
    .join("|");
}
