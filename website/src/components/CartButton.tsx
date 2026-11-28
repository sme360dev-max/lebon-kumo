"use client";

import { useEffect } from "react";
import { cartTotalCents, countItems, formatCents } from "@/lib/cart";
import { menuItem } from "@/lib/content";
import { cartDrawer, useCart, useLiveMenu } from "@/lib/store";
import { IconBag } from "@/components/Icons";

/**
 * The cart button in the header, and (floating) the way back to the order
 * from anywhere: a round button on desktop, a full-width bottom bar on phones
 * ("View order · 2 items · $51.58"). The count bumps when it changes.
 */
export function CartButton({ floating = false }: { floating?: boolean }) {
  const cart = useCart();
  const liveMenu = useLiveMenu();
  const count = countItems(cart);
  // the floating order bar tells the page it is there, so the nav pill can sit above it
  const bar = floating && count > 0;
  useEffect(() => {
    if (!floating) return;
    document.documentElement.toggleAttribute("data-order-bar", bar);
    return () => document.documentElement.removeAttribute("data-order-bar");
  }, [floating, bar]);
  if (floating && count === 0) return null;
  const label = count === 0 ? "Open your order (empty)" : `Open your order (${count} ${count === 1 ? "item" : "items"})`;
  if (floating) {
    const total = formatCents(cartTotalCents(cart, (id) => liveMenu[id]?.price ?? menuItem(id)?.price));
    return (
      <button type="button" className="cart-fab" onClick={cartDrawer.open} aria-label={`${label}, ${total}`} data-testid="cart-fab">
        <IconBag size={20} />
        <span className="cart-fab-text" aria-hidden="true">
          View order <i>·</i> {count} {count === 1 ? "item" : "items"} <i>·</i> <b className="price">{total}</b>
        </span>
        <span key={count} className="cart-count cart-count--bump">
          {count}
        </span>
      </button>
    );
  }
  return (
    <button type="button" className="cart-btn" onClick={cartDrawer.open} aria-label={label} data-testid="cart-button">
      <IconBag size={18} />
      {count > 0 && (
        <span key={count} className="cart-count cart-count--bump" data-testid="cart-count">
          {count}
        </span>
      )}
    </button>
  );
}
