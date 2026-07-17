export interface BloxFruitsStockItem {
  name: string;
  rarity: string;
  price: string;
}

export type BloxFruitsDealer = "normal" | "mirage";

export interface BloxFruitsDealerStock {
  dealer: BloxFruitsDealer;
  label: string;
  items: BloxFruitsStockItem[];
  countdownSeconds: number | null;
}
