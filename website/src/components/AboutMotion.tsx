"use client";

import { useEffect } from "react";
import ornaments from "@/data/ornaments.json";

type OrnamentId = keyof typeof ornaments;

/**
 * An ink ornament in Le Bon's line style (the approved Book drawings, vectorised by
 * scripts/build-characters.mjs into data/ornaments.json): navy ink, with its spot colour where it
 * has one. It draws itself once when it enters the view (the ink's outline, 900ms, then the fill fades
 * in); static after. Decoration only.
 */
export function Ornament({ id, className = "" }: { id: OrnamentId; className?: string }) {
  const o = ornaments[id];
  return (
    <svg className={`aorn ${className}`} viewBox={`0 0 ${o.width} ${o.height}`} aria-hidden="true" data-reveal="draw" data-testid="about-ornament">
      {o.fills.map((fill) => (
        <path key={fill.color} className="aorn-fill" d={fill.d} fill={fill.color} />
      ))}
      <path className="aorn-ink" d={o.ink} fillRule="evenodd" pathLength={1} />
    </svg>
  );
}

/**
 * The About page's only script: things with [data-reveal] are marked [data-shown] once, as they enter
 * the view (photos wipe in from the bottom, ornaments draw themselves; the CSS does the motion). No
 * scroll listener: the two parallax photos use CSS scroll-driven animation where the browser has it.
 */
export function AboutMotion() {
  useEffect(() => {
    const root = document.querySelector(".about");
    if (!root) return;
    const targets = [...root.querySelectorAll("[data-reveal]")];
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seen = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) {
            entry.target.setAttribute("data-shown", "");
            seen.unobserve(entry.target);
          }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    targets.forEach((target) => seen.observe(target));
    root.setAttribute("data-armed", "");
    return () => {
      seen.disconnect();
      root.removeAttribute("data-armed");
    };
  }, []);
  return null;
}
