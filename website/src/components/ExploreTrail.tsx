"use client";

import { useEffect, useState } from "react";
import gsap from "gsap";
import { type ImageAsset, copy } from "@/lib/content";
import { Emphasis } from "@/components/Emphasis";
import { Picture } from "@/components/Picture";
import { CounterLineArt, useDrawOnEnter } from "@/components/LineArt";
import { IconPointer } from "@/components/Icons";

const SPACING = 72; // px of pointer travel between drops

/**
 * "Explore Le Bon" (Organic behaviour): the panel starts empty, over a faint
 * line drawing of Le Bon's real cabinet that draws itself once when the
 * section enters. Dish cut-outs appear only along the pointer's trail, one
 * per 72px of travel, each easing in a little behind the pointer (up to 32px),
 * tilted, at 0.76 scale, then shrinking away.
 *   mouse  moving over the panel
 *   touch  dragging across the panel; and while nobody has touched it for a
 *          while, a slow automatic trail every few seconds so it's never empty
 * Reduced motion: no trail; the drawing is simply there.
 */
export function ExploreTrail({ dishes }: { dishes: ImageAsset[] }) {
  const stageRef = useDrawOnEnter<HTMLDivElement>(0.3);
  // the dish images are only fetched once the panel is close to the screen (they are invisible until a trail)
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setArmed(true);
        io.disconnect();
      },
      { rootMargin: "600px 0px" },
    );
    io.observe(stage);
    return () => io.disconnect();
  }, [stageRef]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const drops = Array.from(stage.querySelectorAll<HTMLElement>("[data-trail-drop]"));
      if (!drops.length) return;
      gsap.set(drops, { xPercent: -50, yPercent: -50, opacity: 0 });
      let inView = false;
      let last: { x: number; y: number } | null = null;
      let count = 0;
      let idle = 0;
      let lastHuman = 0;
      let auto: gsap.core.Tween | null = null;

      const drop = (x: number, y: number) => {
        const el = drops[count % drops.length];
        count += 1;
        stage.dataset.drops = String(count);
        const dx = last ? Math.max(-32, Math.min(32, (x - last.x) * 0.35)) : 0;
        const dy = last ? Math.max(-32, Math.min(32, (y - last.y) * 0.35)) : 0;
        gsap.killTweensOf(el);
        gsap.set(el, { x: x - dx, y: y - dy, zIndex: count, rotation: dx / 8, scale: 0.76, opacity: 0 });
        gsap
          .timeline()
          .to(el, { x, y, opacity: 1, scale: 1, rotation: 0, duration: 0.3, ease: "power3.out" })
          .to(el, { opacity: 0, scale: 0.48, duration: 0.44, ease: "power2.in" }, 0.39);
      };
      const trailTo = (x: number, y: number) => {
        if (last && Math.hypot(x - last.x, y - last.y) < SPACING) return;
        if (!stage.hasAttribute("data-pointer-trail")) stage.setAttribute("data-pointer-trail", "");
        drop(x, y);
        last = { x, y };
        window.clearTimeout(idle);
        idle = window.setTimeout(() => {
          stage.removeAttribute("data-pointer-trail");
          last = null;
        }, 900);
      };

      // a person drawing: a mouse moving, or a finger dragging. Moves are batched into one
      // animation frame, so there is at most one layout read per frame, never one per event.
      let pressed = false;
      let pointer: { x: number; y: number } | null = null;
      let frame = 0;
      const flush = () => {
        frame = 0;
        if (!pointer) return;
        const box = stage.getBoundingClientRect();
        const { x, y } = pointer;
        pointer = null;
        trailTo(x - box.left, y - box.top);
      };
      const onMove = (event: PointerEvent) => {
        if (!inView) return;
        if (event.pointerType !== "mouse" && !pressed) return;
        lastHuman = performance.now();
        auto?.kill();
        pointer = { x: event.clientX, y: event.clientY };
        if (!frame) frame = requestAnimationFrame(flush);
      };
      const onDown = (event: PointerEvent) => {
        if (event.pointerType === "mouse") return;
        pressed = true;
        onMove(event);
      };
      const onUp = () => {
        pressed = false;
      };
      const onLeave = () => {
        last = null;
        window.clearTimeout(idle);
        stage.removeAttribute("data-pointer-trail");
      };

      // touch screens: a slow automatic trail across the panel when nobody is drawing
      const touchOnly = window.matchMedia("(hover: none), (pointer: coarse), (max-width: 767px)").matches;
      const autoTrail = () => {
        if (!inView || document.hidden || performance.now() - lastHuman < 3500) return;
        const box = { width: stage.offsetWidth, height: stage.offsetHeight };
        const path = { t: 0 };
        const flip = Math.random() < 0.5;
        last = null;
        auto = gsap.to(path, {
          t: 1,
          duration: 2.2,
          ease: "sine.inOut",
          onUpdate: () => {
            const t = flip ? 1 - path.t : path.t;
            const x = box.width * (0.12 + 0.76 * t);
            const y = box.height * (0.58 + 0.16 * Math.sin(t * Math.PI * 2));
            trailTo(x, y);
          },
          onComplete: () => {
            last = null;
            stage.dataset.auto = String(Number(stage.dataset.auto ?? 0) + 1);
          },
        });
      };
      const timer = touchOnly ? window.setInterval(autoTrail, 4200) : 0;

      const io = new IntersectionObserver(([entry]) => {
        inView = Boolean(entry?.isIntersecting);
        if (!inView) onLeave();
        else if (touchOnly && !stage.dataset.auto) window.setTimeout(autoTrail, 900);
      });
      io.observe(stage);
      stage.addEventListener("pointermove", onMove, { passive: true });
      stage.addEventListener("pointerdown", onDown);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
      stage.addEventListener("pointerleave", onLeave);
      return () => {
        io.disconnect();
        cancelAnimationFrame(frame);
        window.clearInterval(timer);
        auto?.kill();
        stage.removeEventListener("pointermove", onMove);
        stage.removeEventListener("pointerdown", onDown);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        stage.removeEventListener("pointerleave", onLeave);
        onLeave();
        gsap.killTweensOf(drops);
      };
    });
    return () => mm.revert();
  }, [stageRef]);

  return (
    <div ref={stageRef} className="explore-stage" data-testid="explore-stage">
      <CounterLineArt className="explore-art" />
      <div aria-hidden="true" className="explore-trail">
        {Array.from({ length: dishes.length * 2 }, (_, i) => (
          <div key={i} data-trail-drop className="explore-drop">
            {armed && <Picture image={dishes[i % dishes.length]} sizes="(min-width: 1556px) 280px, (min-width: 768px) 18vw, 140px" alt="" className="explore-dish-wrap" imgClassName="explore-dish" eager />}
          </div>
        ))}
      </div>
      <div className="explore-copy">
        <h2 id="home-explore" className="explore-headline">
          <Emphasis text={copy.home.explore.title} words={copy.home.explore.accent} />
        </h2>
        <p className="explore-line">{copy.home.explore.line}</p>
      </div>
      <p className="explore-hint" data-testid="explore-hint">
        <IconPointer size={16} className="explore-hint-icon" />
        <span className="explore-hint-mouse">Move your mouse to explore the dishes</span>
        <span className="explore-hint-touch">Drag across to explore the dishes</span>
      </p>
    </div>
  );
}
