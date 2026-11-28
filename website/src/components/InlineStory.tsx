"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import type { ImageAsset } from "@/lib/content";
import { Picture } from "@/components/Picture";
import { IconArrowRight } from "@/components/Icons";


export type StoryPart = { text: string; accent?: boolean } | { pill: string; name: string; image: ImageAsset };

/** A real shop photo scattered beside the sentence. `match` is the pill it belongs to. */
export type ScatterPhoto = {
  key: string;
  image: ImageAsset;
  side: "left" | "right";
  /** position in the side column: top in %, inset from the outer edge in %, width in px, tilt in degrees */
  top: number;
  inset: number;
  width: number;
  tilt: number;
  /** parallax: how fast it drifts in on scroll (1 = baseline) */
  speed: number;
  caption?: string;
  match?: string;
};

/**
 * The home story as one large sentence with small photo pills set inline
 * between the words. On a wide screen the words fill from 15% to full as you
 * scroll (scrubbed over about 60vh, no pinning) and each pill opens as its
 * turn comes; phones fill once on enter; reduced motion is static. Hover,
 * focus or tap on a pill shows a larger preview with the dish name, floating
 * over the text so nothing moves.
 */
export function InlineStory({ parts, scatter }: { parts: StoryPart[]; scatter: ScatterPhoto[] }) {
  const rootRef = useRef<HTMLElement>(null);
  const [open, setOpen] = useState<string | null>(null);
  // the pill being hovered or focused: its side photo lights up, the others dim
  const [focus, setFocus] = useState<string | null>(null);
  // the section's photos are fetched only once it comes near the screen (it sits right under the hero)
  const [near, setNear] = useState(false);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setNear(true);
        io.disconnect();
      },
      { rootMargin: "200px 0px" },
    );
    io.observe(root);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    // ScrollTrigger is loaded only when this section mounts, off the critical path
    let mm: gsap.MatchMedia | undefined;
    let dead = false;
    void import("gsap/ScrollTrigger").then(({ ScrollTrigger }) => {
      if (dead) return;
      gsap.registerPlugin(ScrollTrigger);
      const m = gsap.matchMedia();
      mm = m;
      m.add("(min-width: 768px) and (prefers-reduced-motion: no-preference)", () => {
        root.dataset.mode = "scrub";
        const steps = gsap.utils.toArray<HTMLElement>("[data-step]", root);
        const after = gsap.utils.toArray<HTMLElement>(".istory-after", root);
        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: root.querySelector(".istory-sentence"),
            start: "top 78%",
            end: "+=60%",
            scrub: 0.5,
            onUpdate: (self) => (root.dataset.progress = self.progress.toFixed(3)),
          },
        });
        steps.forEach((el, i) => {
          if (el.classList.contains("istory-pill-wrap")) {
            // the mask is on the pill itself, so its preview is never clipped
            tl.fromTo(el.querySelector(".istory-pill"), { clipPath: "inset(0% 50% 0% 50% round 999px)", opacity: 0.2 }, { clipPath: "inset(0% 0% 0% 0% round 999px)", opacity: 1, duration: 1.4, ease: "power2.out" }, i * 0.8);
          } else {
            tl.fromTo(el, { opacity: 0.15 }, { opacity: 1, duration: 1 }, i * 0.8);
          }
        });
        tl.fromTo(after, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 1.6, stagger: 0.4 }, steps.length * 0.8 - 0.6);
        return () => {
          delete root.dataset.mode;
          delete root.dataset.progress;
        };
      });
      // wide screens: the side photos drift in from outside at their own speeds, then follow the mouse a little
      m.add("(min-width: 1180px) and (prefers-reduced-motion: no-preference)", () => {
        root.dataset.scatter = "live";
        const items = gsap.utils.toArray<HTMLElement>(".iscatter-item", root);
        items.forEach((item) => {
          const speed = Number(item.dataset.speed) || 1;
          const from = item.dataset.side === "left" ? -1 : 1;
          gsap.fromTo(
            item,
            { x: from * 180 * speed, y: 140 * speed, opacity: 0 },
            {
              x: 0,
              y: -40 * speed,
              opacity: 1,
              ease: "none",
              scrollTrigger: { trigger: root, start: "top bottom", end: "center 40%", scrub: 0.6 },
            },
          );
        });
        const drifts = items.map((item) => {
          const inner = item.querySelector<HTMLElement>(".iscatter-drift")!;
          const depth = (Number(item.dataset.speed) || 1) * 14;
          return { x: gsap.quickTo(inner, "x", { duration: 1.2, ease: "power3.out" }), y: gsap.quickTo(inner, "y", { duration: 1.2, ease: "power3.out" }), depth };
        });
        // pointer moves are batched into one animation frame: one layout read per frame at most
        let pointer: { x: number; y: number } | null = null;
        let frame = 0;
        const flush = () => {
          frame = 0;
          if (!pointer) return;
          const box = root.getBoundingClientRect();
          const nx = (pointer.x - box.left) / box.width - 0.5;
          const ny = (pointer.y - box.top) / box.height - 0.5;
          pointer = null;
          for (const d of drifts) {
            d.x(-nx * d.depth);
            d.y(-ny * d.depth);
          }
        };
        const onMove = (event: PointerEvent) => {
          if (event.pointerType !== "mouse") return;
          pointer = { x: event.clientX, y: event.clientY };
          if (!frame) frame = requestAnimationFrame(flush);
        };
        const onLeave = () => drifts.forEach((d) => (d.x(0), d.y(0)));
        root.addEventListener("pointermove", onMove, { passive: true });
        root.addEventListener("pointerleave", onLeave);
        return () => {
          cancelAnimationFrame(frame);
          root.removeEventListener("pointermove", onMove);
          root.removeEventListener("pointerleave", onLeave);
          delete root.dataset.scatter;
        };
      });
      // phones: fill once when the sentence comes into view
      m.add("(max-width: 767px) and (prefers-reduced-motion: no-preference)", () => {
        const io = new IntersectionObserver(
          ([entry]) => {
            if (entry?.isIntersecting) {
              root.dataset.revealed = "";
              io.disconnect();
            }
          },
          { threshold: 0.3 },
        );
        io.observe(root);
        return () => io.disconnect();
      });
    });
    return () => {
      dead = true;
      mm?.revert();
    };
  }, []);

  // the marquee (phones and tablets) only runs while it is on screen
  useEffect(() => {
    const marquee = rootRef.current?.querySelector<HTMLElement>(".imarquee");
    if (!marquee) return;
    const io = new IntersectionObserver(([entry]) => marquee.toggleAttribute("data-paused", !entry?.isIntersecting));
    io.observe(marquee);
    return () => io.disconnect();
  }, []);

  // keep each preview inside the screen, and close an open one on outside tap / Escape
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const place = () => {
      for (const wrap of root.querySelectorAll<HTMLElement>(".istory-pill-wrap")) {
        const box = wrap.getBoundingClientRect();
        const half = 130;
        const centre = box.left + box.width / 2;
        const shift = Math.max(12 + half - centre, Math.min(0, window.innerWidth - 12 - half - centre));
        wrap.style.setProperty("--shift", `${Math.round(shift)}px`);
      }
    };
    place();
    const onDown = (event: PointerEvent) => {
      if (!(event.target as HTMLElement).closest(".istory-pill-wrap")) setOpen(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(null);
      const active = document.activeElement as HTMLElement | null;
      if (active && root.contains(active)) active.blur();
    };
    window.addEventListener("resize", place);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", place);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  let step = 0;
  return (
    <section ref={rootRef} className="istory" aria-labelledby="home-story" data-testid="home-story" data-focus={focus ?? undefined}>
      {/* real shop photos, scattered on both sides like prints on a table (wide screens) */}
      <div className="iscatter" aria-hidden="true" data-testid="story-scatter">
        {scatter.map((photo) => (
          <div
            key={photo.key}
            className="iscatter-item"
            data-side={photo.side}
            data-speed={photo.speed}
            data-lit={(focus !== null && photo.match === focus) || undefined}
            data-dim={(focus !== null && photo.match !== focus) || undefined}
            data-testid={`scatter-${photo.key}`}
            style={{ top: `${photo.top}%`, [photo.side]: `${photo.inset}%`, width: `min(${photo.width}px, ${(photo.width / 14.4).toFixed(2)}vw)`, ["--tilt" as string]: `${photo.tilt}deg` }}
          >
            <div className="iscatter-drift">
              <figure className="iscatter-print" style={{ ["--ratio" as string]: `${photo.image.width} / ${photo.image.height}` }}>
                {near ? <Picture image={photo.image} sizes={`${photo.width}px`} alt="" eager /> : <span className="iscatter-hold" />}
                {photo.caption && <figcaption>{photo.caption}</figcaption>}
              </figure>
            </div>
          </div>
        ))}
      </div>
      <div className="istory-inner">
        <p className="home-eyebrow">Coffee house &amp; bar, Dernancourt</p>
        <h2 id="home-story" className="istory-sentence">
          {parts.map((part, p) => {
            if ("pill" in part) {
              const i = step++;
              return (
                <Fragment key={part.pill}>
                  <span
                    className="istory-pill-wrap"
                    data-step
                    style={{ ["--i" as string]: i }}
                    data-open={open === part.pill || undefined}
                    data-testid={`story-pill-${part.pill}`}
                    onPointerEnter={() => setFocus(part.pill)}
                    onPointerLeave={() => setFocus(null)}
                    onFocus={() => setFocus(part.pill)}
                    onBlur={() => setFocus(null)}
                  >
                    <button
                      type="button"
                      className="istory-pill"
                      aria-label={`Photo: ${part.name}`}
                      aria-expanded={open === part.pill}
                      onClick={() => setOpen(open === part.pill ? null : part.pill)}
                    >
                      {near && <Picture image={part.image} sizes="260px" alt="" eager />}
                    </button>
                    <span className="istory-preview" role="img" aria-label={part.name} data-testid={`story-preview-${part.pill}`}>
                      {near && <Picture image={part.image} sizes="260px" alt="" />}
                      <span className="istory-preview-name">{part.name}</span>
                    </span>
                  </span>{" "}
                </Fragment>
              );
            }
            return part.text.split(" ").map((word, w) => {
              const i = step++;
              return (
                <Fragment key={`${p}-${w}`}>
                  <span className={`istory-word${part.accent ? " istory-word--accent" : ""}`} data-step style={{ ["--i" as string]: i }}>
                    {word}
                  </span>{" "}
                </Fragment>
              );
            });
          })}
        </h2>
        <p className="istory-after istory-text">At Dernancourt Shopping Centre, we serve specialty coffee and brunch classics with a Lebanese touch.</p>
        <div className="istory-after">
          <Link href="/about/" className="home-story-link" data-testid="link-about">
            Read our story <IconArrowRight size={16} />
          </Link>
        </div>
      </div>
      {/* phones and tablets: the same photos as a slow marquee under the sentence */}
      <div className="imarquee" aria-hidden="true" data-testid="story-marquee">
        <div className="imarquee-track">
          {[...scatter, ...scatter].map((photo, i) => (
            <figure
              key={`${photo.key}-${i}`}
              className="iscatter-print imarquee-item"
              style={{ ["--tilt" as string]: `${photo.tilt * 0.6}deg`, ["--ratio" as string]: `${photo.image.width} / ${photo.image.height}` }}
            >
              {near ? <Picture image={photo.image} sizes="(max-width: 767px) 40vw, 200px" alt="" eager /> : <span className="iscatter-hold" />}
              {photo.caption && <figcaption>{photo.caption}</figcaption>}
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
