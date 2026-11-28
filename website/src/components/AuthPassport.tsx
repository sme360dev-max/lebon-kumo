"use client";

import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from "react";
import { stampDate } from "@/components/PassportStamp";
import { Seal } from "@/components/Seal";

/**
 * the booklet's pose:
 *  closed / peek  shut, cover up (peek: the cover lifted a little by the email's length)
 *  open           Create account: the cover open, the identity page slid forward out of the booklet
 *  in             the identity page back in (the cover still open)
 *  hello          sign-in success: the cover opens about 25 degrees toward the viewer
 *  won            a new passport: shut, turned 12 degrees toward the viewer
 */
export type BookPose = "closed" | "peek" | "open" | "in" | "hello" | "won";
/** the seal on the cover: Le Bon's generic one pressed blind; the member's drawn in; then foiled in gold */
export type CoverSeal = "generic" | "morph" | "foil";

/**
 * The Le Bon Passport on /login and /signup ("the Passport Atelier"): a real object in the centre of the
 * light-blue field, the giant "LE BON" split around it, a soft contact shadow under it.
 *  - materials (round 10): navy leather with a fine grain, LE BON / PASSPORT pressed in and gold-foiled
 *    (a band of light crosses the foil only, following the pointer), a stitched spine, a ribbon, cotton
 *    paper, a page block with real thickness.
 *  - the cover carries the Le Bon Seal (components/Seal.tsx): before anyone signs in, the generic seal
 *    as a blind deboss (no colour, only relief). On success the member's own seal draws in, and gold
 *    foil flows into it from the centre.
 *  - Create account: the cover lifts open and the identity page slides forward (a small exploded view:
 *    the cover, the page, the page stack). The name is letterpressed into the page as it is typed and
 *    the member's seal draws itself beside it.
 * Idle it floats and tilts toward the mouse (6 degrees at most). Phones: CSS animations only. Reduced
 * motion: still; every state simply appears.
 */
export function AuthPassport({
  pose,
  lift = 0,
  nudge = 0,
  typed = 0,
  shake = 0,
  seal,
  member = "",
  still,
  pressing,
  hold,
  sheen,
  pageName = "",
  pageSeal = "",
  memberNo = "",
  since = "",
  caption,
  status,
}: {
  pose: BookPose;
  /** 0..1, already eased: how far the cover is lifted (the email's length) */
  lift?: number;
  /** the password's length: each new dot gives the cover's edge a tiny nudge */
  nudge?: number;
  /** characters typed into the form: each one moves the foil's light a step */
  typed?: number;
  /** a wrong sign-in: each new value gives the booklet one small shake */
  shake?: number;
  seal: CoverSeal;
  /** the member's name, for their seal on the cover (only ever set after a successful sign-in / sign-up) */
  member?: string;
  /** the cover's seal is simply there (no drawing, no flow): someone already signed in */
  still?: boolean;
  /** the press comes down: the booklet dips 4px */
  pressing?: boolean;
  /** "Press to emboss" is being held: the page sinks back and the cover starts to close */
  hold?: boolean;
  /** one pass of light over the fresh foil */
  sheen?: boolean;
  /** the identity page: the name as typed, and the (debounced) name its seal is drawn from */
  pageName?: string;
  pageSeal?: string;
  memberNo?: string;
  since?: string;
  caption?: string;
  /** read to screen readers (the booklet itself is decoration) */
  status?: string;
}) {
  const tableRef = useRef<HTMLDivElement>(null);
  const pointerFoil = useRef(50);
  const foilStep = useRef(0);
  const open = pose === "open" || pose === "in";
  // the giant wordmark is measured by its font: it appears once the display font is in, so it never shifts
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    let alive = true;
    void document.fonts.ready.then(() => alive && setFontsReady(true));
    return () => {
      alive = false;
    };
  }, []);

  /* the entrance plays once per visit. On a full page load AuthPage's inline script has already decided,
     before first paint; arriving by a client-side link, decide here (before paint too). Leaving the page
     clears the flag on <html>, so coming back within the visit never replays it. */
  useLayoutEffect(() => {
    const root = document.documentElement;
    try {
      if (!root.hasAttribute("data-pass-enter") && !sessionStorage.getItem("lebon.pass.entered") && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        sessionStorage.setItem("lebon.pass.entered", "1");
        root.setAttribute("data-pass-enter", "");
      }
    } catch {
      /* private mode: no entrance */
    }
    return () => root.removeAttribute("data-pass-enter");
  }, []);

  /* tilt: pointer on desktop, device orientation on phones (only after a tap on the passport) */
  useEffect(() => {
    const table = tableRef.current;
    if (!table) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    let next: { x: number; y: number } | null = null;
    const apply = () => {
      frame = 0;
      if (!next) return;
      // at most 6 degrees either way
      table.style.setProperty("--ty", `${(next.x * 12).toFixed(2)}deg`);
      table.style.setProperty("--tx", `${(-next.y * 12).toFixed(2)}deg`);
      // unitless (-0.5..0.5): the wordmark's parallax, the page block and the ribbon
      table.style.setProperty("--mx", next.x.toFixed(3));
      table.style.setProperty("--my", next.y.toFixed(3));
      // the band of light on the foil (and on the blind seal's relief) follows the pointer across the cover
      pointerFoil.current = 50 - next.x * 50;
      table.style.setProperty("--foil", `${(pointerFoil.current + foilStep.current).toFixed(1)}%`);
      next = null;
    };
    const queue = (x: number, y: number) => {
      next = { x: Math.max(-0.5, Math.min(0.5, x)), y: Math.max(-0.5, Math.min(0.5, y)) };
      if (!frame) frame = requestAnimationFrame(apply);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const box = table.getBoundingClientRect();
      queue((event.clientX - box.left) / box.width - 0.5, (event.clientY - box.top) / box.height - 0.5);
    };
    const onLeave = () => queue(0, 0);
    table.addEventListener("pointermove", onMove, { passive: true });
    table.addEventListener("pointerleave", onLeave, { passive: true });
    type DOE = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };
    const doe = typeof DeviceOrientationEvent === "undefined" ? undefined : (DeviceOrientationEvent as DOE);
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const onTilt = (event: DeviceOrientationEvent) => {
      if (event.gamma === null || event.beta === null) return;
      queue(event.gamma / 60, (event.beta - 45) / 60);
    };
    let listening = false;
    const listen = () => {
      if (listening) return;
      listening = true;
      window.addEventListener("deviceorientation", onTilt, { passive: true });
    };
    const onTap = () => {
      if (!coarse || !doe || listening) return;
      if (typeof doe.requestPermission !== "function") return listen();
      doe
        .requestPermission()
        .then((answer) => answer === "granted" && listen())
        .catch(() => {});
    };
    table.addEventListener("pointerdown", onTap, { passive: true });
    // off-screen, the idle CSS animations (float, shadow, foil, ribbon) rest
    const io = new IntersectionObserver(([entry]) => table.toggleAttribute("data-offscreen", !entry.isIntersecting));
    io.observe(table);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
      table.removeEventListener("pointermove", onMove);
      table.removeEventListener("pointerleave", onLeave);
      table.removeEventListener("pointerdown", onTap);
      if (listening) window.removeEventListener("deviceorientation", onTilt);
    };
  }, []);

  /* typing plays with the light: every character moves the foil's band a step */
  useEffect(() => {
    const table = tableRef.current;
    if (!table || typed === 0) return;
    foilStep.current = ((typed * 9) % 36) - 18;
    table.style.setProperty("--foil", `${(pointerFoil.current + foilStep.current).toFixed(1)}%`);
  }, [typed]);

  const personal = seal !== "generic" && Boolean(member);
  return (
    <div ref={tableRef} className="login-stage" data-open={open || undefined} data-pose={pose} data-testid="login-stage">
      {/* the hero's giant wordmark, light blue on light blue, split around the booklet */}
      {/* (drawn as SVG text: decoration, so it is never the page's largest "content" paint) */}
      <svg className="login-brand" aria-hidden="true" data-ready={fontsReady || undefined} data-testid="login-brand">
        <text x="50%" y="50%" className="login-brand-word login-brand-le">
          LE
        </text>
        <text x="50%" y="50%" className="login-brand-word login-brand-bon">
          BON
        </text>
      </svg>
      {/* the booklet floats: its soft contact shadow on the field below */}
      <span className="login-contact" aria-hidden="true" data-testid="login-contact" />
      <div className="login-float" aria-hidden="true">
        <div
          className="apass"
          data-pose={pose}
          data-open={open || undefined}
          data-seal={seal}
          data-still={still || undefined}
          data-press={pressing || undefined}
          data-hold={hold || undefined}
          data-sheen={sheen || undefined}
          data-shake={shake > 0 ? (shake % 2 ? "a" : "b") : undefined}
          data-nudge={nudge > 0 ? (nudge % 2 ? "a" : "b") : undefined}
          data-foil={typed > 0 ? (typed % 2 ? "a" : "b") : undefined}
          data-testid="login-booklet"
          style={{ ["--lift" as string]: lift.toFixed(3) } as CSSProperties}
        >
          {/* the entrance (a drop and a turn from the back cover) and the press's dip move this wrapper */}
          <div
            className="apass-enter"
            data-testid="login-enter"
            onAnimationEnd={(event) => {
              // the entrance is over: clear its flag, so nothing can replay it later in the visit
              if (event.animationName === "apass-enter") document.documentElement.removeAttribute("data-pass-enter");
            }}
          >
            <div className="apass-tilt">
              <div className="pbook apass-book">
                {/* the ribbon bookmark: sewn in at the spine, hanging out at the bottom */}
                <span className="apass-ribbon" data-testid="login-ribbon" />
                {/* the booklet's thickness: the page block, leaf on leaf, on the back board */}
                <span className="apass-pages" data-testid="login-pages" />
                {/* the back cover, seen only while the booklet turns over on its way in */}
                <span className="apass-backcover" />
                {/* the page stack: the next page, under the identity page */}
                <div className="pbase">
                  <div className="pface lp-paper" />
                </div>
                {/* the identity page: in Create account it slides forward out of the booklet */}
                <div className="apass-idpage" data-testid="login-identity">
                  <div className="pface lp-paper">
                    <div className="ppage lp-id">
                      <p className="ppage-head">
                        <span>Passport</span>
                        <span>Le Bon Coffee House &amp; Bar</span>
                      </p>
                      <div className="lp-id-body">
                        {/* the seal's place: a dotted circle until there is a name to draw it from */}
                        <div className="lp-sealbox" data-empty={!pageSeal || undefined} data-testid="login-page-seal">
                          {pageSeal && <Seal name={pageSeal} draw />}
                        </div>
                        <dl className="lp-fields">
                          <div>
                            <dt>Name</dt>
                            <dd data-testid="login-holder">
                              {/* letterpressed as it is typed: each new letter is pressed in (no cursor) */}
                              {[...pageName.toUpperCase()].map((char, i) => (
                                <span key={`${i}${char}`} className="lp-char">
                                  {char === " " ? " " : char}
                                </span>
                              ))}
                            </dd>
                          </div>
                          <div>
                            <dt>Member no.</dt>
                            <dd data-testid="login-number">{memberNo && <span className="lp-set">{memberNo}</span>}</dd>
                          </div>
                          <div>
                            <dt>Member since</dt>
                            <dd data-testid="login-since">{since && stampDate(since)}</dd>
                          </div>
                        </dl>
                      </div>
                      <p className="ppage-foot">Dernancourt, SA</p>
                    </div>
                  </div>
                </div>
                <div className="pleaf apass-cover">
                  <div className="pleaf-front">
                    <div className="pface pface--cover">
                      <div className="pcover lp-cover">
                        <span className="pcover-grain" />
                        <span className="lp-spine" />
                        <span className="lp-stitch" data-testid="login-stitch" />
                        <p className="pcover-foil pcover-title">Le Bon</p>
                        {/* the seal: pressed blind (generic) until someone is in; then their own, foiled */}
                        <div className="cseal" data-testid="login-cover-seal">
                          <span className="cseal-layer cseal-blind cseal-generic">
                            <Seal generic />
                            <span className="cseal-mark mark mark-emblem" />
                          </span>
                          {personal && (
                            <>
                              <span className="cseal-layer cseal-blind cseal-member">
                                <Seal name={member} draw={!still} />
                              </span>
                              <span className="cseal-layer cseal-gold" data-testid="login-cover-foil">
                                <Seal name={member} />
                              </span>
                            </>
                          )}
                          {/* the light: a band across the seal's lines only, following the pointer */}
                          <span className="cseal-layer cseal-light">{personal ? <Seal name={member} /> : <Seal generic />}</span>
                        </div>
                        <p className="pcover-foil pcover-word">Passport</p>
                      </div>
                    </div>
                  </div>
                  <div className="pleaf-back">
                    {/* the inside of the cover: plain endpaper, Le Bon's mark pressed into it */}
                    <div className="pface pface--left lp-paper lp-paper--left">
                      <div className="ppage lp-endpaper">
                        <span className="lp-endmark mark mark-emblem" />
                        <p className="ppage-foot">Le Bon Coffee House &amp; Bar</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      {caption && (
        <p className="login-caption" data-testid="login-caption">
          {caption}
        </p>
      )}
      <p className="sr-only" role="status" data-testid="login-status">
        {status}
      </p>
    </div>
  );
}
