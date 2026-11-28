"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import type { ImageAsset } from "@/lib/content";
import { Picture } from "@/components/Picture";
import { IconArrowRight } from "@/components/Icons";

export type ExploreLinkItem = { id: string; title: string; href: string; line: string; image: ImageAsset };

const PEEK_W = 220;
const PEEK_H = 160;

/**
 * The three links under "Explore Le Bon", with an Organic-style image reveal:
 * with a mouse, a small rounded photo fades and scales in on hover and follows
 * the cursor (eased) inside that column, then hides on leave. Keyboard focus
 * shows it at the top right of the column. Touch: no follow; the photo shows
 * statically above the title on tap or focus (CSS).
 */
export function ExploreLinks({ links }: { links: readonly ExploreLinkItem[] }) {
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const mm = gsap.matchMedia();
    mm.add({ hover: "(hover: hover) and (pointer: fine)", reduce: "(prefers-reduced-motion: reduce)" }, (ctx) => {
      if (!ctx.conditions?.hover) return;
      const reduce = Boolean(ctx.conditions?.reduce);
      const cleanups: Array<() => void> = [];
      for (const item of Array.from(list.querySelectorAll<HTMLElement>(".explore-item"))) {
        const peek = item.querySelector<HTMLElement>(".explore-peek");
        if (!peek) continue;
        gsap.set(peek, { opacity: 0, scale: 0.85, x: 0, y: 0 });
        const ease = reduce ? 0 : 0.55;
        const toX = gsap.quickTo(peek, "x", { duration: ease, ease: "power3.out" });
        const toY = gsap.quickTo(peek, "y", { duration: ease, ease: "power3.out" });
        const place = (clientX: number, clientY: number, instant = false) => {
          const box = item.getBoundingClientRect();
          const x = Math.max(0, Math.min(box.width - PEEK_W, clientX - box.left - PEEK_W / 2));
          const y = clientY - box.top - PEEK_H - 18;
          if (instant) gsap.set(peek, { x, y });
          else {
            toX(x);
            toY(y);
          }
        };
        const show = () => {
          item.setAttribute("data-peek", "");
          gsap.to(peek, { opacity: 1, scale: 1, duration: reduce ? 0 : 0.4, ease: "power3.out", overwrite: "auto" });
        };
        const hide = () => {
          item.removeAttribute("data-peek");
          gsap.to(peek, { opacity: 0, scale: 0.85, duration: reduce ? 0 : 0.3, ease: "power2.in", overwrite: "auto" });
        };
        const onEnter = (e: PointerEvent) => {
          if (e.pointerType !== "mouse") return;
          place(e.clientX, e.clientY, true);
          show();
        };
        let pointer: { x: number; y: number } | null = null;
        let frame = 0;
        const flush = () => {
          frame = 0;
          if (pointer) place(pointer.x, pointer.y);
          pointer = null;
        };
        const onMove = (e: PointerEvent) => {
          if (e.pointerType !== "mouse") return;
          pointer = { x: e.clientX, y: e.clientY };
          if (!frame) frame = requestAnimationFrame(flush);
        };
        const onFocus = () => {
          const box = item.getBoundingClientRect();
          gsap.set(peek, { x: Math.max(0, box.width - PEEK_W), y: -PEEK_H - 12 });
          show();
        };
        item.addEventListener("pointerenter", onEnter);
        item.addEventListener("pointermove", onMove, { passive: true });
        item.addEventListener("pointerleave", hide);
        item.addEventListener("focusin", onFocus);
        item.addEventListener("focusout", hide);
        cleanups.push(() => {
          cancelAnimationFrame(frame);
          item.removeEventListener("pointerenter", onEnter);
          item.removeEventListener("pointermove", onMove);
          item.removeEventListener("pointerleave", hide);
          item.removeEventListener("focusin", onFocus);
          item.removeEventListener("focusout", hide);
          item.removeAttribute("data-peek");
        });
      }
      return () => cleanups.forEach((fn) => fn());
    });
    return () => mm.revert();
  }, []);

  return (
    <ul ref={listRef} className="explore-links" data-testid="home-links">
      {links.map((link) => (
        <li key={link.id} className="explore-item">
          <div className="explore-peek" aria-hidden="true" data-testid={`${link.id}-peek`}>
            <Picture image={link.image} sizes="220px" alt="" />
          </div>
          <Link href={link.href} aria-labelledby={link.id} aria-describedby={`${link.id}-line`} className="explore-link" data-testid={link.id}>
            <div className="explore-title-row">
              <h3 id={link.id} className="explore-title">
                <span className="explore-title-text">{link.title}</span>
              </h3>
              <IconArrowRight size={24} className="explore-arrow" />
            </div>
            <span id={`${link.id}-line`} className="explore-link-line">
              {link.line}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
