"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

const links = [
  { href: "/menu/", label: "Menu" },
  { href: "/book/", label: "Book" },
  { href: "/passport/", label: "Passport" },
  { href: "/about/", label: "About" },
  { href: "/visit/", label: "Visit" },
] as const;

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * The main navigation: ONE floating pill with text labels, mounted once for
 * the whole site. Desktop: top-centre, level with the logo. Phones: a floating
 * pill at the bottom of the screen (above the order bar when there is one).
 * A navy indicator slides to the item under the pointer or keyboard focus and
 * settles on the current page. Scrolling down hides it, scrolling up brings it
 * back; it never hides near the top of the page or while it has focus.
 */
export function NavPill() {
  const pathname = usePathname();
  const isCurrent = (href: string) => pathname === href || pathname === href.slice(0, -1);
  const current = links.findIndex((link) => isCurrent(link.href));
  const navRef = useRef<HTMLElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const [lit, setLit] = useState(current);
  const [hidden, setHidden] = useState(false);
  const [ready, setReady] = useState(false);

  /* the indicator: transform for the position, width for the label it sits under (only on hover, focus or resize) */
  const place = useCallback((index: number) => {
    const indicator = indicatorRef.current;
    const item = itemRefs.current[index];
    setLit(index);
    if (!indicator) return;
    if (!item) {
      indicator.style.opacity = "0";
      return;
    }
    indicator.style.opacity = "1";
    indicator.style.width = `${item.offsetWidth}px`;
    indicator.style.transform = `translateX(${item.offsetLeft}px)`;
  }, []);

  useIsoLayoutEffect(() => {
    place(current);
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, [current, place]);

  // the labels can change width when the web font arrives or the screen resizes
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const ro = new ResizeObserver(() => place(current));
    ro.observe(nav);
    return () => ro.disconnect();
  }, [current, place]);

  /* hide on scroll down, show on scroll up: one rAF per frame at most, passive, reads scrollY only */
  useEffect(() => {
    let last = window.scrollY;
    let queued = false;
    const onScroll = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        const y = window.scrollY;
        const dy = y - last;
        if (y < 120) setHidden(false);
        else if (dy > 6 && !navRef.current?.contains(document.activeElement)) setHidden(true);
        else if (dy < -6) setHidden(false);
        if (Math.abs(dy) > 6 || y < 120) last = y;
        // touch <html> only when the state really changes (an attribute write restyles the whole page)
        const float = y >= 120;
        if (document.documentElement.hasAttribute("data-nav-float") !== float) document.documentElement.toggleAttribute("data-nav-float", float);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (document.documentElement.hasAttribute("data-nav-hidden") !== hidden) document.documentElement.toggleAttribute("data-nav-hidden", hidden);
  }, [hidden]);

  return (
    <nav
      ref={navRef}
      className="nav-pill"
      aria-label="Main"
      data-hidden={hidden}
      data-ready={ready || undefined}
      data-testid="nav-pill"
      onPointerLeave={() => place(current)}
      onFocus={() => setHidden(false)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) place(current);
      }}
    >
      <span ref={indicatorRef} className="nav-indicator" aria-hidden="true" />
      {links.map(({ href, label }, i) => (
        <Link
          key={href}
          ref={(node) => void (itemRefs.current[i] = node)}
          href={href}
          // no prefetch: the pill is on screen on every page, and prefetching all five routes would pull in their
          // preloaded hero images (book terrazzo, about band) on whichever page you are on
          prefetch={false}
          className="nav-item"
          aria-current={i === current ? "page" : undefined}
          data-lit={i === lit}
          onPointerEnter={() => place(i)}
          onFocus={() => place(i)}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
