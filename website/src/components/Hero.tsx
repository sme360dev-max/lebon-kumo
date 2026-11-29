"use client";

import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import type { HeroDrink, HeroScene } from "@/lib/content";
import { Picture } from "@/components/Picture";
import { IconChevronLeft, IconChevronRight } from "@/components/Icons";
import { LiquidSwirl } from "@/lib/liquid-swirl";

/**
 * The Kumo hero. ONE still studio photo: the glass, the ice and the backdrop
 * never change. Only the liquid inside the glass changes (a masked, syrup-like
 * swirl on a canvas), with the tile contents. There is no label on the glass.
 *
 * The loop, as in the Kumo reference (_reference/v2/kumo-loop/TIMELINE.md):
 *   0.00  a light-blue panel covers the card
 *   0.50  the panel slides down (gone by ~0.95), the scene pushes in slightly (1.04 → 1)
 *   1.50  logo, nav and cart fade in
 *   1.60  the ingredients fly in along the arc; the title types in
 *   then  every 4s the next drink (one master timeline per change, below)
 *   end   after the last drink the card fades back to the panel and it repeats
 *
 * One change of drink is ONE GSAP timeline (the master clock for the tiles and the liquid):
 *   0.00  the swirl starts and, with it, the old ingredients drift on along the arc and out; the
 *         wordmark dims a touch
 *   0.55  the old tiles are gone: the tile set switches to the next drink, unseen (so a visible
 *         tile always belongs to the current drink, data-shown)
 *   0.55  the next drink's ingredients enter from the lower left of the arc
 *   1.20  they land; the wordmark is back up
 *   1.30  the swirl is complete (100ms after the landing)
 * A change never starts before the next liquid has loaded, so the tiles always match the drink in
 * the glass. Reduced motion: no flight and no swirl; tiles and liquid change together
 * in one short cross-fade.
 */

const SWIRL_EVERY = 4000;
const FIRST_SWIRL = 550; // after the intro has finished
const LEAVE = 0.55; // seconds into a change: the old tiles are gone; the tile set switches, unseen
const LAND = 1.2; // the new tiles land
const SWIRL_FOR = LAND + 0.1; // the swirl runs from the start of the change to just after the landing
const TILE_SIZES = "(max-width: 767px) 90px, 225px";

/**
 * Ask the browser to fetch a drink's ingredient cut-outs ahead of time with
 * <link rel="preload"> hints (same srcset and sizes as the tiles, so the tile
 * that renders later picks the cached file). No React work, no decoding on
 * the main thread.
 */
function preloadTiles(drink: HeroDrink | undefined) {
  if (!drink || typeof document === "undefined") return;
  for (const tile of new Set(drink.tiles)) {
    const href = `${tile.file}-${tile.widths.at(-1)}.avif`;
    if (document.head.querySelector(`link[data-tile="${tile.id}"]`)) continue;
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "image";
    link.type = "image/avif";
    link.href = href;
    link.setAttribute("imagesrcset", tile.widths.map((w) => `${tile.file}-${w}.avif ${w}w`).join(", "));
    link.setAttribute("imagesizes", TILE_SIZES);
    link.dataset.tile = tile.id;
    document.head.appendChild(link);
  }
}
const DRIFT = 0.28; // slots per second
const TITLE_CPS = 26; // characters per second while typing

type Slot = { x: number; y: number; rot: number };

/** A point on the tile arc for a continuous slot position s in [-3, 3]. */
function arcPoint(s: number, card: { w: number; h: number }, glass: { x: number; y: number; top: number }, tile: number, phone: boolean): Slot {
  if (phone) {
    // phones: a tight arc over the glass; only |s| < ~1.5 is visible (4 tiles), and it always fits the screen
    const u = s / 2;
    const rx = (card.w / 2 - tile * 0.62) / 0.98;
    return { x: glass.x + u * rx, y: glass.top - tile * 0.62 + u * u * card.h * 0.17, rot: u * 20 };
  }
  const u = s / 3; // −1 … 1
  const rx = card.w * 0.56;
  const top = glass.y - card.h * 0.03;
  const drop = card.h * 0.3;
  return { x: glass.x + u * rx, y: top + u * u * drop, rot: u * 30 };
}

/** "Everything's good here." → "Everything's⏎good here.": on phones the last two words share the second line. */
function titleLines(title: string) {
  return title.replace(/ (\S+) (\S+)$/,"\n$1\u00a0$2");
}

/** Where the two-line headline starts, in card space (it is bottom-anchored, so typing never moves this). */
function titleTop(card: HTMLElement, height: number) {
  const titles = card.querySelector<HTMLElement>(".hero-titles");
  const h1 = titles?.querySelector<HTMLElement>(".hero-title");
  if (!titles || !h1) return height * 0.8;
  const cs = getComputedStyle(h1);
  const line = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.05;
  return height - (parseFloat(getComputedStyle(titles).bottom) || 0) - 2 * line;
}

const wrap = gsap.utils.wrap(-3, 3);
/** phones: four places around the glass (left / right, how far down the free band, how far out) */
const PHONE_SLOTS = [
  { side: -1, at: 0.08, reach: 0.55 },
  { side: 1, at: 0.36, reach: 0.4 },
  { side: -1, at: 0.7, reach: 0.25 },
  { side: 1, at: 0.98, reach: 0.6 },
];
// keep animations on wall-clock time: a busy main thread at load must not stretch the intro
gsap.ticker.lagSmoothing(0);
const JITTER = [5, -7, 3, -4, 8, -2];
const LIFT = [-0.012, 0.018, -0.006, 0.01, -0.016, 0.004];

export function Hero({ drinks, scene, title, header }: { drinks: HeroDrink[]; scene: HeroScene; title: string; header: ReactNode }) {
  const count = drinks.length;
  const [active, setActive] = useState(0);
  const [tileSet, setTileSet] = useState(0);

  const cardRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const glassRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const brandRef = useRef<HTMLDivElement>(null);
  const kickerRef = useRef<HTMLParagraphElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLSpanElement>(null);
  const tileRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const faceRefs = useRef<Array<HTMLSpanElement | null>>([]);

  const swirl = useRef<LiquidSwirl | null>(null);
  const shown = useRef(0);
  // v: the slow drift along the arc; intro: 0 = off-stage, 1 = on the arc;
  // c: a change of drink, 0 = resting, 0 -> 1 = drifting out to the right, -1 -> 0 = flying in from the left
  const drift = useRef({ v: 0, intro: 1, c: 0 });
  const reduced = useRef(false);
  const running = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const intro = useRef<gsap.core.Timeline | null>(null);
  const change = useRef<gsap.core.Timeline | null>(null);
  const goRef = useRef<(to: number) => void>(() => {});

  /* the card and glass geometry, measured on resize only (never inside the frame loop) */
  const geo = useRef({ w: 0, h: 0, size: 120, phone: false, center: { x: 0, y: 0, top: 0 }, gw: 0, titleTop: 0, brandBottom: 0 });

  /* ── tile layout: called every frame while drifting; it only writes transforms ── */
  const layout = useCallback(() => {
    const { w, h, size, phone, center, gw } = geo.current;
    if (!w) return;
    const c = { width: w, height: h };
    const { v, intro: p, c: change } = drift.current;
    if (phone) {
      // phones: two ingredients each side of the glass, staggered, in the band between the wordmark and
      // the title; they bob gently, and enter / leave sideways on the same timeline as desktop
      // (from under the wordmark down to just above the arrows, which sit beside the glass base)
      const top = geo.current.brandBottom + 10 + size / 2;
      const bottom = geo.current.titleTop - 70 - size / 2;
      const band = Math.max(0, bottom - top);
      const inner = gw / 2 + size * 0.5 + 4;
      tileRefs.current.forEach((tile, i) => {
        if (!tile) return;
        const slot = PHONE_SLOTS[i];
        if (!slot) {
          tile.style.opacity = "0";
          return;
        }
        const out = Math.abs(change) + (1 - p);
        const room = Math.max(0, Math.min(center.x - inner, w - center.x - inner) - size / 2 - 6);
        const x = center.x + slot.side * (inner + room * slot.reach + out * size * 0.9);
        const y = top + band * slot.at + Math.sin(v * 1.6 + i * 1.7) * 4 + change * size * 0.25;
        tile.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(slot.side * 8 + JITTER[i % JITTER.length] + change * 20).toFixed(2)}deg) scale(${(1 - Math.min(1, out) * 0.12).toFixed(3)})`;
        tile.style.opacity = String(Math.max(0, 1 - Math.min(1, out) * 1.15));
      });
      return;
    }
    tileRefs.current.forEach((tile, i) => {
      if (!tile) return;
      // during the intro every tile starts further back along the arc (lower left) and sweeps up
      // phones sit half a slot over, so at rest four tiles show and none hides behind the straw
      // a change slides every tile along the arc: out to the right, then the new set in from the left
      const s = Math.max(-3.9, wrap(i + v + (phone ? 0.5 : 0)) - (1 - p) * 6.2 + change * 2.6);
      const pt = arcPoint(s, { w: c.width, h: c.height }, center, size, phone);
      // fade out at the ends of the arc (phones show a shorter stretch: about 4 tiles), and while changing
      const edge = phone ? Math.max(0, Math.abs(s) - 1.45) / 0.45 : Math.max(0, Math.abs(s) - 2.55) / 0.45;
      const scale = 1 - Math.abs(change) * 0.12;
      // written straight to the style: transform and opacity only, no layout, no tween objects
      tile.style.transform = `translate(${pt.x.toFixed(1)}px, ${(pt.y + LIFT[i % LIFT.length] * c.height).toFixed(1)}px) rotate(${(pt.rot + JITTER[i % JITTER.length] + change * 24).toFixed(2)}deg) scale(${scale.toFixed(3)})`;
      tile.style.opacity = String(Math.max(0, Math.min(1 - edge, 1 - Math.abs(change) * 1.15)));
    });
  }, []);

  /* ── size the tiles and keep the layout in step with the card ── */
  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const measure = () => {
      const { width, height } = card.getBoundingClientRect();
      // free-floating cut-outs, larger than the old cards (they have no frame around them)
      const tile = Math.round(width < 768 ? Math.min(width * 0.21, 88) : Math.max(130, Math.min(225, width * 0.152, height * 0.25)));
      card.style.setProperty("--tile", `${tile}px`);
      // the glass in card space, from layout offsets: unaffected by the stage's push-in transform
      const glass = glassRef.current;
      const scene = glass?.offsetParent as HTMLElement | null;
      if (glass && scene) {
        const left = scene.offsetLeft + glass.offsetLeft;
        const top = scene.offsetTop + glass.offsetTop;
        geo.current = {
          w: width,
          h: height,
          size: tile,
          phone: width < 768,
          center: { x: left + glass.offsetWidth / 2, y: top + glass.offsetHeight * 0.36, top },
          gw: glass.offsetWidth,
          titleTop: titleTop(card, height),
          brandBottom: 0,
        };
        // the wordmark sits either side of the glass, as large as the room on each side allows: every letter
        // stays inside the card with 24px clear (plus the intro's 4% push-in), never clipped. Its words'
        // widths are measured in ems (they don't change with the size); the trailing letter-spacing is empty.
        const right = left + glass.offsetWidth;
        card.style.setProperty("--glass-l", `${Math.round(left)}px`);
        card.style.setProperty("--glass-r", `${Math.round(right)}px`);
        const le = card.querySelector<HTMLElement>(".hero-brand-le");
        const bon = card.querySelector<HTMLElement>(".hero-brand-bon");
        const fs = bon ? parseFloat(getComputedStyle(bon).fontSize) : 0;
        if (bon && fs > 0) {
          // the emblem is as tall as the capitals: measure the cap height of the display font
          const ctx = document.createElement("canvas").getContext("2d");
          if (ctx) {
            const cs = getComputedStyle(bon);
            ctx.font = `${cs.fontWeight} 100px ${cs.fontFamily}`;
            const cap = ctx.measureText("E").actualBoundingBoxAscent / 100;
            if (cap > 0.4 && cap < 0.95) card.style.setProperty("--cap", cap.toFixed(3));
          }
        }
        if (le && bon && fs > 0) {
          const emLe = le.offsetWidth / fs - 0.12;
          const emBon = bon.offsetWidth / fs - 0.12;
          const safe = 24 + width * 0.02;
          const fit =
            width >= 768
              ? Math.min((left - width * 0.02 - safe) / emLe, (width - right - width * 0.02 - safe) / emBon)
              : (width - 2 * safe) / (emLe + emBon + 0.12 + 0.3); // phones: one centred line, "LE BON"
          card.style.setProperty("--brand-fit", `${Math.max(24, Math.floor(fit))}px`);
        }
        const brand = card.querySelector<HTMLElement>(".hero-brand");
        geo.current.brandBottom = brand ? brand.offsetTop + brand.offsetHeight : height * 0.3;
        if (width < 768) {
          // phones: the glass is placed from the wordmark's size (just set), so read it again
          const l = scene.offsetLeft + glass.offsetLeft;
          const t = scene.offsetTop + glass.offsetTop;
          geo.current.center = { x: l + glass.offsetWidth / 2, y: t + glass.offsetHeight * 0.36, top: t };
          geo.current.gw = glass.offsetWidth;
        }
      }
      swirl.current?.resize();
      layout();
    };
    measure();
    // the wordmark's widths are measured in the display font: measure again once it has loaded
    void document.fonts?.ready.then(measure);
    const ro = new ResizeObserver(measure);
    ro.observe(card);
    return () => ro.disconnect();
  }, [layout]);

  /* ── the liquid canvas ── */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const s = new LiquidSwirl(canvas, drinks.map((d) => d.liquid));
    swirl.current = s;
    s.show(shown.current);
    return () => s.destroy();
  }, [drinks]);

  /* ── continuous drift (and the intro sweep) ── */
  useEffect(() => {
    // nothing moves while the hero is off-screen, the tab is hidden or motion is reduced
    // the slow drift shares GSAP's ticker with every timeline: one clock for the whole hero
    const tick = (_time: number, dt: number) => {
      if (!running.current || reduced.current) return;
      drift.current.v += (dt / 1000) * DRIFT;
      layout();
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, [layout]);

  /* ── changing drink: swirl the liquid, swap the tiles ── */
  useEffect(() => {
    goRef.current = (target: number) => {
      const to = ((target % count) + count) % count;
      if (to === shown.current) return;
      intro.current?.progress(1);
      change.current?.progress(1);
      shown.current = to;
      setActive(to);
      if (reduced.current) {
        // no flight, no swirl: once the next liquid is here, tiles and liquid change together
        // in one short cross-fade (opacity only)
        void (swirl.current?.whenReady(to) ?? Promise.resolve()).then(() => {
          if (shown.current !== to) return;
          const parts = [canvasRef.current, ...faceRefs.current].filter(Boolean);
          change.current?.kill();
          const tl = gsap.timeline({ onComplete: () => void (change.current = null) });
          change.current = tl;
          tl.to(parts, { opacity: 0, duration: 0.16, ease: "power1.in" });
          tl.call(() => {
            swirl.current?.show(to);
            setTileSet(to);
          });
          tl.to(parts, { opacity: 1, duration: 0.22, ease: "power1.out" });
        });
        return;
      }
      // the drink after this one starts downloading now, while this change plays
      preloadTiles(drinks[(to + 1) % count]);
      const s = swirl.current;
      if (s && !s.isReady(to)) {
        // the next liquid is still loading (a slow phone network): start the change once it is here
        void s.whenReady(to).then(() => {
          if (shown.current === to && !change.current) play(to);
        });
        return;
      }
      play(to);
    };
    const play = (to: number) => {
      const card = cardRef.current;
      // ONE timeline for the whole change: tiles, liquid and wordmark share its clock
      const d = drift.current;
      const sw = { t: 0 };
      const tl = gsap.timeline({ onComplete: () => void (change.current = null) });
      change.current = tl;
      // 1. the swirl starts, and the old ingredients drift on along the arc and out
      tl.call(() => {
        card?.setAttribute("data-swirling", "true");
        swirl.current?.begin(to);
      }, undefined, 0);
      tl.to(sw, { t: 1, duration: SWIRL_FOR, ease: "none", onUpdate: () => swirl.current?.render(sw.t) }, 0);
      tl.fromTo(d, { c: 0 }, { c: 1, duration: LEAVE, ease: "power2.in", immediateRender: false }, 0);
      tl.to(brandRef.current, { opacity: 0.55, duration: LEAVE, ease: "sine.inOut" }, 0);
      // 2. the old tiles are gone: switch the tile set while none is seen
      tl.call(() => setTileSet(to), undefined, LEAVE);
      // 3. the next drink's ingredients fly in and land at LAND
      tl.fromTo(d, { c: -1 }, { c: 0, duration: LAND - LEAVE, ease: "power2.out", immediateRender: false }, LEAVE);
      tl.to(brandRef.current, { opacity: 1, duration: LAND - LEAVE, ease: "sine.inOut" }, LEAVE);
      // 4. the swirl completes 100ms after the landing
      tl.call(() => card?.removeAttribute("data-swirling"), undefined, SWIRL_FOR);
      if (!running.current) tl.pause();
    };
  }, [count, drinks]);

  /* ── the loop ── */
  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    reduced.current = motion.matches;
    let inView = true;
    const faces = () => faceRefs.current.filter(Boolean);

    const schedule = (ms: number) => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(step, ms);
    };
    // the next drink; after the last one, fade to the panel and start the loop again
    const step = () => {
      if (!running.current) return;
      if (shown.current < count - 1) {
        goRef.current(shown.current + 1);
        schedule(SWIRL_EVERY);
      } else {
        card.dataset.phase = "outro";
        gsap.set(panelRef.current, { y: 0, yPercent: 0 });
        gsap.fromTo(panelRef.current, { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "power1.inOut", onComplete: startLoop });
      }
    };

    let first = true;
    const startLoop = () => {
      intro.current?.kill();
      // back to the first drink while the panel covers the card
      shown.current = 0;
      setActive(0);
      setTileSet(0);
      swirl.current?.show(0);
      drift.current.intro = 0;
      card.dataset.phase = "intro";
      const el = titleRef.current;
      const typed = titleLines(title);
      const chars = { n: 0 };
      const tl = gsap.timeline({
        onComplete: () => {
          card.dataset.phase = "idle";
          schedule(FIRST_SWIRL);
        },
      });
      intro.current = tl;
      const arrows = card.querySelectorAll(".hero-arrow");
      tl.set(panelRef.current, { y: 0, yPercent: 0, opacity: 1 }, 0);
      tl.set(stageRef.current, { scale: 1.04 }, 0);
      tl.set([headerRef.current, kickerRef.current, ...arrows], { opacity: 0 }, 0);
      // the wordmark fades and settles in with the curtain, then stays still for the whole loop
      tl.set(brandRef.current, { opacity: 0, scale: 1.06 }, 0);
      tl.set(faces(), { opacity: 0 }, 0);
      tl.call(() => {
        if (el) el.textContent = "";
      }, undefined, 0);
      tl.call(() => void (card.dataset.typing = "true"), undefined, 1.75);
      // first load: the panel is gone within ~0.6s on every screen; later loops keep the Kumo beat
      const reveal = first ? 0.12 : 0.5;
      first = false;
      tl.to(panelRef.current, { yPercent: 100, duration: 0.45, ease: "power2.inOut" }, reveal);
      tl.to(stageRef.current, { scale: 1, duration: 1.9, ease: "power2.out" }, reveal);
      tl.to(brandRef.current, { opacity: 1, scale: 1, duration: 1.6, ease: "power2.out" }, reveal + 0.1);
      tl.to([headerRef.current, kickerRef.current, ...arrows], { opacity: 1, duration: 0.4, ease: "power1.out" }, 1.5);
      // the ingredients fly in along the arc and land
      tl.to(drift.current, { intro: 1, duration: 1.0, ease: "power3.out" }, 1.6);
      tl.to(faces(), { opacity: 1, duration: 0.35, stagger: 0.04 }, 1.65);
      tl.to(chars, {
        n: typed.length,
        duration: typed.length / TITLE_CPS,
        ease: "none",
        onUpdate: () => {
          if (el) el.textContent = typed.slice(0, Math.round(chars.n));
        },
        onComplete: () => void delete card.dataset.typing,
      }, 1.75);
      // once the intro has landed, fetch the next drink's ingredients so the first change never waits
      tl.call(() => preloadTiles(drinks[1 % count]), undefined, 2.7);
      if (!running.current) tl.pause();
    };

    const sync = () => {
      const run = inView && !document.hidden && !reduced.current;
      card.dataset.autoplay = run ? "on" : "off";
      if (run === running.current) return;
      running.current = run;
      if (run) {
        change.current?.resume();
        if (intro.current && intro.current.progress() < 1) intro.current.resume();
        else schedule(SWIRL_EVERY);
      } else {
        window.clearTimeout(timer.current);
        intro.current?.pause();
        change.current?.pause();
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        sync();
      },
      { threshold: 0.25 },
    );

    const clearPanel = window.setTimeout(() => {
      if (!reduced.current && panelRef.current && Number(gsap.getProperty(panelRef.current, "yPercent")) < 100 && card.dataset.phase === "intro") {
        gsap.set(panelRef.current, { yPercent: 100 });
      }
    }, 1200);
    if (reduced.current) {
      card.dataset.phase = "static";
      card.dataset.autoplay = "off";
    } else {
      startLoop(); // starts paused; sync() below resumes it when the hero is on screen
    }
    card.setAttribute("data-ready", "true");
    observer.observe(card);
    document.addEventListener("visibilitychange", sync);
    const onMotion = () => {
      reduced.current = motion.matches;
      if (reduced.current) {
        intro.current?.progress(1);
        layout();
        gsap.set(panelRef.current, { opacity: 0 });
        gsap.set([brandRef.current, kickerRef.current], { opacity: 1, scale: 1 });
      }
      sync();
    };
    motion.addEventListener("change", onMotion);
    sync();

    // a manual change restarts the clock so the next auto-step is a full beat away
    const onManual = () => {
      if (running.current) schedule(SWIRL_EVERY);
    };
    card.addEventListener("hero:manual", onManual);
    return () => {
      window.clearTimeout(timer.current);
      window.clearTimeout(clearPanel);
      intro.current?.kill();
      change.current?.kill();
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", onMotion);
      card.removeEventListener("hero:manual", onManual);
    };
  }, [count, title, layout, drinks]);

  const manual = (target: number) => {
    goRef.current(target);
    cardRef.current?.dispatchEvent(new Event("hero:manual"));
  };

  const current = drinks[active];
  const named = drinks[tileSet];

  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  const { width: SW, height: SH } = scene.size;

  return (
    <section className="hero" aria-roledescription="carousel" aria-label={title} data-testid="hero" data-active={active} data-drink={current.key}>
      <div ref={cardRef} className="hero-card" data-testid="hero-card" style={{ ["--scene-ratio" as string]: SW / SH }}>
        <div ref={stageRef} className="hero-stage">
          {/* the deepest layer: a giant wordmark behind the glass and the tiles; it never changes with the drink */}
          <div ref={brandRef} className="hero-brand" aria-hidden="true" data-testid="hero-wordmark">
            {/* wide screens: "LE" ends just left of the glass and "BON" starts just right of it, so the
                glass reads as the space and every letter shows; phones: one centred line */}
            <span className="hero-brand-word hero-brand-le">
              {/* the café's own face emblem (public/brand/emblem-arch.svg as a mask), cap height, in the
                  wordmark's colour: one lockup with the letters */}
              <span className="hero-brand-logo mark mark-emblem" data-testid="hero-logo" />
              LE
            </span>
            <span className="hero-brand-word hero-brand-bon">BON</span>
          </div>
          <div className="hero-scene">
            <Picture image={scene.photo} sizes="(orientation: portrait) 124vh, 100vw" alt={scene.photo.alt} priority className="hero-photo" />

            {/* the glass itself, cut from the same photo, so tiles can pass behind it with no seam */}
            <div
              ref={glassRef}
              className="hero-glass"
              style={{ left: pct(scene.glassBox.left, SW), top: pct(scene.glassBox.top, SH), width: pct(scene.glassBox.width, SW), height: pct(scene.glassBox.height, SH) }}
            >
              <Picture image={scene.glass} sizes="(max-width: 640px) 50vw, 20vw" alt="" eager />
            </div>

            {/* the liquid (the outgoing and the incoming drink share this one canvas) is clipped by the glass's
                own silhouette, the same alpha the glass layer is cut with: nothing can show past its walls */}
            <div
              className="hero-liquid-clip"
              data-testid="hero-liquid-clip"
              style={{
                left: pct(scene.glassBox.left, SW),
                top: pct(scene.glassBox.top, SH),
                width: pct(scene.glassBox.width, SW),
                height: pct(scene.glassBox.height, SH),
                ["--glass-mask" as string]: `url("${scene.glass.file}-${scene.glass.widths.at(-1)}.webp")`,
              }}
            >
              <canvas
                ref={canvasRef}
                className="hero-liquid"
                data-testid="hero-liquid"
                data-colour={current.colour}
                aria-hidden="true"
                style={{
                  left: pct(scene.liquidBox.left - scene.glassBox.left, scene.glassBox.width),
                  top: pct(scene.liquidBox.top - scene.glassBox.top, scene.glassBox.height),
                  width: pct(scene.liquidBox.width, scene.glassBox.width),
                  height: pct(scene.liquidBox.height, scene.glassBox.height),
                }}
              />
            </div>
          </div>

          {/* the current drink, for screen readers only: nothing is written on the glass */}
          <p className="sr-only" data-testid="hero-now" data-drink={named.key} data-index={tileSet} aria-live="polite">
            {named.label}
          </p>

          {drinks.map((drink, i) => (
            <button
              key={drink.key}
              ref={(node) => void (tileRefs.current[i] = node)}
              type="button"
              className="hero-tile"
              onClick={() => manual(i)}
              aria-label={`Show ${drink.label}`}
              aria-current={i === active}
              data-testid={`hero-tile-${drink.key}`}
            >
              {/* a free-floating cut-out of one of the current drink's ingredients (the next drink's are
                  already fetched: preloadTiles) */}
              <span ref={(node) => void (faceRefs.current[i] = node)} className="hero-tile-face">
                <span key={drinks[tileSet].key} className="hero-tile-cut" data-on="true">
                  <Picture image={drinks[tileSet].tiles[i % drinks[tileSet].tiles.length]} sizes={TILE_SIZES} alt="" eager />
                </span>
              </span>
            </button>
          ))}
        </div>

        <div className="hero-vignette" aria-hidden="true" />
        <div className="hero-grain" aria-hidden="true" />

        <div ref={headerRef} className="hero-header">
          {header}
        </div>

        <div className="hero-titles" data-testid="hero-titles">
          <p ref={kickerRef} className="hero-kicker" data-testid="hero-kicker">
            LE BON · COFFEE HOUSE &amp; BAR · DERNANCOURT
          </p>
          <h1 className="hero-title display" aria-label={title}>
            <span ref={titleRef} aria-hidden="true" className="hero-title-text">
              {titleLines(title)}
            </span>
            <span className="hero-cursor" aria-hidden="true" />
          </h1>
        </div>

        <button type="button" className="hero-arrow" data-dir="prev" onClick={() => manual(active - 1)} aria-label="Previous drink" data-testid="hero-prev">
          <IconChevronLeft size={18} />
        </button>
        <button type="button" className="hero-arrow" data-dir="next" onClick={() => manual(active + 1)} aria-label="Next drink" data-testid="hero-next">
          <IconChevronRight size={18} />
        </button>

        <div ref={panelRef} className="hero-panel" aria-hidden="true" />
      </div>
    </section>
  );
}
