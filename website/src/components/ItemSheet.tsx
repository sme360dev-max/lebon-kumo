"use client";

import { useEffect, useRef, useState } from "react";
import { type MenuItem, formatPrice } from "@/lib/content";
import { MAX_QTY, formatCents, toCents } from "@/lib/cart";
import { cartActions, useLiveItem } from "@/lib/store";
import { Picture } from "@/components/Picture";
import { IconClose, IconMinus, IconPlus } from "@/components/Icons";

/**
 * Item detail: a drawer from the right on desktop, a bottom sheet on phones.
 * Big photo (when the item has one), the full description, a quantity stepper
 * and "Add to order". Escape or the scrim closes it; focus stays inside.
 */
export function ItemSheet({ item, onClose }: { item: MenuItem; onClose: () => void }) {
  const [qty, setQty] = useState(1);
  // live: the admin's price and today's availability (demo: menu.json)
  const { price, available } = useLiveItem(item.id, item.price);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    const panel = panelRef.current;
    const lastFocus = document.activeElement as HTMLElement | null;
    panel?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab" || !panel) return;
      const focusable = [...panel.querySelectorAll<HTMLElement>("button:not([disabled]), a[href], input, select, textarea")];
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const current = document.activeElement;
      if (event.shiftKey && (current === first || current === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = overflow;
      lastFocus?.focus?.({ preventScroll: true });
    };
  }, []);

  const add = () => {
    cartActions.add(item.id, qty);
    onClose();
  };

  return (
    <div className="isheet" role="dialog" aria-modal="true" aria-labelledby="item-sheet-title" data-testid="item-sheet">
      <button type="button" className="isheet-scrim" onClick={onClose} aria-label="Close" tabIndex={-1} />
      <div className="isheet-panel" ref={panelRef} tabIndex={-1}>
        <button type="button" className="round-btn isheet-close" onClick={onClose} aria-label="Close" data-testid="item-close">
          <IconClose size={18} />
        </button>
        {item.photo ? (
          <div className="isheet-photo">
            <Picture image={item.photo} sizes="(max-width: 767px) 100vw, 460px" eager />
          </div>
        ) : (
          <div className="isheet-photo isheet-photo--none" aria-hidden="true" />
        )}
        <div className="isheet-body">
          <p className="isheet-cat">{item.section}</p>
          <div className="isheet-head">
            <h2 id="item-sheet-title" className="isheet-title">
              {item.name}
            </h2>
            <span className="isheet-price price">{formatPrice(price)}</span>
          </div>
          {item.description && <p className="isheet-desc">{item.description}</p>}
        </div>
        <div className="isheet-foot">
          <div className="qty" role="group" aria-label="Quantity">
            <button type="button" onClick={() => setQty((n) => Math.max(1, n - 1))} disabled={qty <= 1} aria-label="One fewer" data-testid="item-qty-minus">
              <IconMinus size={14} />
            </button>
            <span className="price" aria-live="polite" data-testid="item-qty">
              {qty}
            </span>
            <button type="button" onClick={() => setQty((n) => Math.min(MAX_QTY, n + 1))} disabled={qty >= MAX_QTY} aria-label="One more" data-testid="item-qty-plus">
              <IconPlus size={14} />
            </button>
          </div>
          <button type="button" className="pill pill-ink isheet-add" onClick={add} disabled={!available} data-testid="item-add">
            {available ? `Add to order · ${formatCents(toCents(price) * qty)}` : "Sold out today"}
          </button>
        </div>
      </div>
    </div>
  );
}
