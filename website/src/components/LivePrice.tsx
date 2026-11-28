"use client";

import { formatPrice } from "@/lib/content";
import { useLiveItem } from "@/lib/store";

/** A menu item's price as text: the price set in the admin once the live menu has loaded (lib/store), else menu.json's. */
export function LivePrice({ id, price }: { id: string; price: number }) {
  return <>{formatPrice(useLiveItem(id, price).price)}</>;
}
