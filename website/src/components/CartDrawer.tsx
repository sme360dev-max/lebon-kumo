"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { cartTotalCents, countItems, formatCents, toCents } from "@/lib/cart";
import { STAMPS_FOR_REWARD } from "@/lib/passport";
import { business, menuItem } from "@/lib/content";
import { cartActions, cartDrawer, passportActions, useCart, useCartDrawer, usePassport } from "@/lib/store";
import { IconArrowUpRight, IconCheck, IconClose, IconMinus, IconPlus } from "@/components/Icons";
import { Picture } from "@/components/Picture";

export function CartDrawer() {
  const open = useCartDrawer();
  const cart = useCart();
  const passport = usePassport();
  const [placed, setPlaced] = useState<null | { stamped: boolean; stamps: number }>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    lastFocus.current = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") cartDrawer.close();
    };
    document.addEventListener("keydown", onKey);
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = overflow;
      lastFocus.current?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  const close = () => {
    setPlaced(null);
    cartDrawer.close();
  };

  const total = cartTotalCents(cart, (id) => menuItem(id)?.price);
  const count = countItems(cart);

  const placeDemoOrder = () => {
    const before = passport.stamps;
    passportActions.stamp(menuItem(cart[0]?.id ?? "")?.name);
    cartActions.clear();
    const stamped = before < STAMPS_FOR_REWARD;
    setPlaced({ stamped, stamps: stamped ? before + 1 : before });
  };

  return (
    <div className="drawer" role="dialog" aria-modal="true" aria-label="Your order" data-testid="cart-drawer">
      <button type="button" className="drawer-scrim" onClick={close} aria-label="Close your order" tabIndex={-1} />
      <div className="drawer-panel" ref={panelRef} tabIndex={-1}>
        <div className="drawer-head">
          <div>
            <h2 className="display-sm text-[1.7rem]">Your order</h2>
            <p className="demo-note mt-2">Demo cart: nothing is ordered or charged</p>
          </div>
          <button type="button" className="round-btn shrink-0" onClick={close} aria-label="Close" data-testid="cart-close">
            <IconClose size={18} />
          </button>
        </div>

        {placed ? (
          <div className="drawer-body" data-testid="order-placed">
            <div className="drawer-placed">
              <span className="drawer-placed-icon">
                <IconCheck size={26} />
              </span>
              <h3 className="display-sm text-[1.5rem]">Demo order placed</h3>
              <p className="text-ink-soft">
                This is a browser-only demo, so no order reached the café and nothing was charged.
                {placed.stamped
                  ? ` One purchase = one stamp: your Passport now has ${placed.stamps} of ${STAMPS_FOR_REWARD}.`
                  : " Your Passport is already full: redeem your free coffee to start a new card."}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <Link href="/passport/" className="pill pill-ink" onClick={close}>
                  See your Passport
                </Link>
                <a href={business.orderUrl} target="_blank" rel="noreferrer" className="pill pill-ghost">
                  Order for real on Uber Eats <IconArrowUpRight size={15} />
                </a>
              </div>
            </div>
          </div>
        ) : cart.length === 0 ? (
          <div className="drawer-body">
            <div className="drawer-placed" data-testid="cart-empty">
              <h3 className="display-sm text-[1.5rem]">Nothing here yet</h3>
              <p className="text-ink-soft">Add a coffee, a smoothie or something from the all day breakfast.</p>
              <Link href="/menu/" className="pill pill-ink" onClick={close}>
                Browse the menu
              </Link>
            </div>
          </div>
        ) : (
          <>
            <ul className="drawer-body drawer-lines" data-testid="cart-lines">
              {cart.map((line) => {
                const item = menuItem(line.id);
                if (!item) return null;
                return (
                  <li key={line.id} className="drawer-line" data-testid={`cart-line-${line.id}`}>
                    <div className="drawer-thumb" style={{ background: item.photo ? undefined : "var(--color-sky-soft)" }}>
                      {item.photo ? (
                        <Picture image={item.photo} sizes="64px" alt="" imgClassName="h-full w-full object-cover" />
                      ) : (
                        <span className="display-sm text-[1.3rem]">{item.name.charAt(0)}</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold leading-tight">{item.name}</p>
                      <p className="price text-sm text-ink-soft">{formatCents(toCents(item.price))} each</p>
                      <div className="mt-2 flex items-center gap-2">
                        <div className="qty">
                          <button
                            type="button"
                            onClick={() => cartActions.setQty(line.id, line.qty - 1)}
                            aria-label={`One fewer ${item.name}`}
                            data-testid={`qty-minus-${line.id}`}
                          >
                            <IconMinus size={14} />
                          </button>
                          <span className="price" aria-label={`Quantity ${line.qty}`} data-testid={`qty-${line.id}`}>
                            {line.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => cartActions.setQty(line.id, line.qty + 1)}
                            aria-label={`One more ${item.name}`}
                            data-testid={`qty-plus-${line.id}`}
                          >
                            <IconPlus size={14} />
                          </button>
                        </div>
                        <button
                          type="button"
                          className="text-sm font-semibold underline underline-offset-4"
                          onClick={() => cartActions.remove(line.id)}
                          data-testid={`remove-${line.id}`}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                    <p className="price font-semibold">{formatCents(toCents(item.price) * line.qty)}</p>
                  </li>
                );
              })}
            </ul>

            <div className="drawer-foot">
              <div className="flex items-baseline justify-between">
                <span className="text-ink-soft">
                  Total ({count} {count === 1 ? "item" : "items"})
                </span>
                <span className="display-sm price text-[1.7rem]" data-testid="cart-total">
                  {formatCents(total)}
                </span>
              </div>
              <button type="button" className="pill pill-ink w-full py-4 text-base" onClick={placeDemoOrder} data-testid="place-order">
                Place demo order
              </button>
              <a href={business.orderUrl} target="_blank" rel="noreferrer" className="pill pill-ghost w-full">
                Order for real on Uber Eats <IconArrowUpRight size={15} />
              </a>
              <p className="text-xs leading-snug text-ink-soft">
                Prices are Le Bon&rsquo;s Uber Eats prices (Nov 2026) and may differ in store. A demo order adds one stamp to
                your Le Bon Passport.
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
