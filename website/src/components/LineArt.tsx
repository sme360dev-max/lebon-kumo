"use client";

import { type ReactNode, useEffect, useRef } from "react";
import art from "@/components/line-art.json";

/**
 * Hook: once the element scrolls into view, its line art draws itself exactly
 * once: every stroke with pathLength=1 animates stroke-dashoffset 1 → 0 over
 * ~2s, lightly staggered (Web Animations), and the element gets `data-drawn`.
 * Reduced motion: the drawing is simply there.
 */
export function useDrawOnEnter<T extends HTMLElement>(threshold = 0.25) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // children marked data-rise wait (hidden) until the element enters, then fade and rise in once
    if (!still) el.classList.add("reveal-pending");
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        io.disconnect();
        el.dataset.drawn = "";
        el.classList.remove("reveal-pending");
        if (still) return;
        // [data-fade]: paragraphs simply fade in, nothing moves
        el.querySelectorAll<HTMLElement>("[data-fade]").forEach((item, i) => {
          item.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, delay: i * 140, easing: "ease", fill: "backwards" });
        });
        el.querySelectorAll<HTMLElement>("[data-rise]").forEach((item, i) => {
          item.animate([{ opacity: 0, transform: "translateY(18px)" }, { opacity: 1, transform: "none" }], {
            duration: 800,
            delay: i * 120,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            fill: "backwards",
          });
        });
        el.querySelectorAll<SVGElement>(".line-art [pathLength]").forEach((stroke, i) => {
          stroke.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
            duration: 2000,
            delay: (i % 24) * 18 + Math.floor(i / 24) * 60,
            easing: "cubic-bezier(0.45, 0, 0.25, 1)",
            fill: "backwards",
          });
        });
      },
      { threshold },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return ref;
}

/** An SVG of one-weight strokes; every path draws itself once its container gets `data-drawn`. */
/** A client wrapper that draws its line art and raises its [data-rise] children once it enters. */
export function DrawOnEnter({ children, className = "", threshold = 0.2, testId }: { children: ReactNode; className?: string; threshold?: number; testId?: string }) {
  const ref = useDrawOnEnter<HTMLDivElement>(threshold);
  return (
    <div ref={ref} className={className} data-testid={testId}>
      {children}
    </div>
  );
}

export function LineArtSvg({ viewBox, className = "", preserve = "xMidYMid slice", children, testId }: { viewBox: string; className?: string; preserve?: string; children: ReactNode; testId?: string }) {
  return (
    <svg viewBox={viewBox} preserveAspectRatio={preserve} className={`line-art ${className}`} aria-hidden="true" focusable="false" data-testid={testId}>
      {children}
    </svg>
  );
}

/**
 * Le Bon's real cake and pastry cabinet as line art, traced from the photo
 * (Canny edges, the longest contours only, simplified and smoothed; three
 * isolated specks removed).
 */
export function CounterLineArt({ className = "" }: { className?: string }) {
  return (
    <LineArtSvg viewBox={art.counter.viewBox} className={className} testId="counter-line-art">
      {art.counter.paths.map((d, i) => (
        <path key={i} d={d} pathLength={1} />
      ))}
    </LineArtSvg>
  );
}
