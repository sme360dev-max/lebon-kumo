"use client";

import { type CSSProperties, type ReactNode, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";

/**
 * The Book page's scenes: an ink illustration printed on warm ivory paper, one per tab. Line-drawn people,
 * props and context lines (Codex drawings, vectorised by scripts/build-characters.mjs into
 * public/book/sprite.svg): navy ink and three spot colours (light blue, rust, ivory), nothing else.
 *  - table (1-8), a meal at the café: the window and two pendants behind (the pendants sway); a round
 *    table for 1-2, a long table for 3-8 with a back row; guests (three people in turn) walk in, pull a
 *    chair and sit, each with a blue cup or a plate; a tent card mirrors the form; a waiting figure at
 *    the 9th try.
 *  - function (9-40), a party: a garland overhead, a long table with a cloth, about 60% of the crowd
 *    seated and 40% standing in twos and threes around it, a pile of gifts. Never more than 14 figures;
 *    a big crowd eases the camera out and thins the back row. The occasion drives one moment, every 8s:
 *    a birthday cake is carried in and the standing guests clap; otherwise someone gives a toast and the
 *    glasses go up. On submit everyone raises a glass.
 *  - catering (10+), "we cook, you host": three panels the scene's own camera pans across as the form is
 *    filled: the kitchen (boards and boxes follow the quantities), on the way (the van, or a hand-over at
 *    the counter for pick-up), and your place (the garden table, guests helping themselves).
 * Depth on desktop: the context lines, the people and the front props move a little with the pointer
 * (8 / 4 / 0 px). On a tab switch the scene cross-fades with a 3% scale ease. All motion is CSS
 * (transform / opacity); the only timers are the arrivals and the 2s beat of the party's moment.
 * Reduced motion: everyone is simply in place (catering shows the third panel).
 *
 * Geometry is in the drawings' own units (figures are 1024 square, feet on y = 900). The chair's seat is
 * matched to the seated poses' seat line (y 620) and the tabletops sit 90 above it (y 530).
 */

export type SceneKind = "table" | "function" | "catering";

const BASE = 900;
const SEAT_LINE = 620;
const TOP = SEAT_LINE - 90; // the tabletop
const CHAIR_S = (BASE - SEAT_LINE) / (BASE - 615); // the chair's seat is drawn at y 615
const ROUND_S = (BASE - TOP) / (BASE - 623); // the round table's top is drawn at y 623
const LONG_S = (BASE - TOP) / (BASE - 636); // the long table's top is drawn at y 636
const CLOTH_S = (BASE - TOP) / (BASE - 632); // the clothed table's top is drawn at y 632
const LONG_W = 1024 * LONG_S;
const KNEE = 659; // a seated pose's knees (facing right), in its tile
const MIRROR_KNEE = 1024 - KNEE;
const PAIR = KNEE + 40 - MIRROR_KNEE; // a facing-right seat to the facing-left seat across from it
const BACK_LIFT = 67; // the back row sits higher
const BACK_S = 0.9;
const STAND_CX = 491; // a standing figure's middle, in its tile
const ARRIVE_MS = 1600;
const LEAVE_MS = 1200;
const PANEL = 2400; // catering: one panel's width
const COUNTER = 560; // catering: the kitchen counter's top

type Seat = { x: number; face: 1 | -1; row: 0 | 1 };
type Layout = { seats: Seat[]; furniture: ReactNode; view: { x: number; w: number }; card: { x: number; scale: number } };
type Move = { seat: number; kind: "arrive" | "leave"; delay: number; id: number };

const SPRITE = "/book/sprite.svg";
const sym = (id: string, extra?: { className?: string; transform?: string; style?: CSSProperties; wide?: number; high?: number }) => (
  <use href={`${SPRITE}#${id}`} width={extra?.wide ?? 1024} height={extra?.high ?? 1024} className={extra?.className} transform={extra?.transform} style={extra?.style} />
);
/** scale `s` about (cx, anchorY), then move the drawing's cx to `at` */
const centred = (cx: number, at: number, s: number, anchorY = BASE) => `translate(${at - cx} 0) translate(${cx} ${anchorY}) scale(${s}) translate(${-cx} ${-anchorY})`;
const roundTable = (x: number) => <use key="rt" href={`${SPRITE}#prop-round-table`} width="1024" height="1024" transform={centred(513, x, ROUND_S)} />;
const longTable = (x: number, key: string) => <use key={key} href={`${SPRITE}#prop-long-table`} width="1024" height="1024" transform={centred(512, x, LONG_S)} />;
/** a pair of seats facing each other, centred on cx */
const pair = (cx: number, row: 0 | 1): Seat[] => {
  const x = cx - (KNEE + 20);
  return [
    { x, face: 1, row },
    { x: x + PAIR, face: -1, row },
  ];
};
/** a standing figure whose middle is at x */
const standing = (id: string, x: number, face: 1 | -1 = 1, extra?: { className?: string; style?: CSSProperties; key?: string }) => (
  <g key={extra?.key ?? `${id}${x}`} className={extra?.className} style={extra?.style} transform={face === 1 ? `translate(${x - STAND_CX} 0)` : `translate(${x + STAND_CX} 0) scale(-1 1)`}>
    {sym(id)}
  </g>
);
/** a small prop standing on a surface at height `top` (the props are drawn standing on y = 643) */
const onSurface = (id: string, x: number, top: number, s = 1, extra?: { className?: string; key?: string; style?: CSSProperties }) => (
  <g key={extra?.key ?? `${id}${x}`} className={extra?.className} style={extra?.style} transform={`translate(${x - 512} ${top - 643}) translate(512 643) scale(${s}) translate(-512 -643)`}>
    {sym(id)}
  </g>
);

function tableLayout(n: number, phone: boolean): Layout {
  if (n <= 2) return { seats: pair(1200, 0), furniture: roundTable(1200), view: { x: 1200 - 650, w: 1300 }, card: { x: 1200, scale: 1.5 } };
  if (n <= 4)
    return {
      seats: [...pair(1200, 0), ...pair(1200, 1)],
      furniture: longTable(1200, "lt"),
      view: phone ? { x: 1200 - 700, w: 1400 } : { x: 1200 - 850, w: 1700 },
      card: { x: 700, scale: 2.4 },
    };
  return {
    seats: [...pair(870, 0), ...pair(870, 1), ...pair(1530, 0), ...pair(1530, 1)],
    furniture: [longTable(1200 - LONG_W / 2, "lt1"), longTable(1200 + LONG_W / 2, "lt2")],
    view: phone ? { x: 1200 - 950, w: 1900 } : { x: 250, w: 1800 },
    card: { x: 420, scale: 2.6 },
  };
}
/** the party: one clothed table (two facing pairs, front and back), people standing either side */
function functionLayout(phone: boolean): Layout {
  return {
    seats: [...pair(870, 0), ...pair(1530, 0), ...pair(870, 1), ...pair(1530, 1)],
    // the cloth is drawn 1024 wide: stretched a little further sideways, so the card has the table's left end
    furniture: (
      <use key="cloth" href={`${SPRITE}#prop-long-table-cloth`} width="1024" height="1024" transform={`translate(1200 ${BASE}) scale(${CLOTH_S * 1.2} ${CLOTH_S}) translate(-512 ${-BASE})`} />
    ),
    view: phone ? { x: 1200 - 1250, w: 2500 } : { x: 1200 - 1600, w: 3380 },
    card: { x: 475, scale: 1.75 },
  };
}
/** where the standing guests gather: twos and threes, left and right of the table (x, facing) */
const STAND_SPOTS: Array<[number, 1 | -1]> = [
  [2300, 1],
  [2460, -1],
  [10, 1],
  [170, -1],
  [2610, -1],
  [-160, 1],
];

/** phones: one either side */
const PHONE_SPOTS: Array<[number, 1 | -1]> = [
  [2200, -1],
  [130, 1],
];

const PEOPLE = ["P1", "P2", "P3"];
/** person, pose and prop for a seat: neighbours differ, cups and plates alternate */
const guestOf = (i: number) => {
  const who = PEOPLE[i % 3];
  const cup = Math.floor(i / 2) % 2 === i % 2;
  return { who, sit: cup ? "sit-cup" : "sit-eat", prop: cup ? "prop-cup-blue" : "prop-plate-food" };
};

const noop = () => () => {};
const query = (q: string) => ({
  subscribe: (fn: () => void) => {
    const m = window.matchMedia(q);
    m.addEventListener("change", fn);
    return () => m.removeEventListener("change", fn);
  },
  get: () => window.matchMedia(q).matches,
});
const reducedQ = query("(prefers-reduced-motion: reduce)");
const phoneQ = query("(max-width: 767px)");

export function BookScene({
  kind,
  count,
  card,
  done = false,
  waiting = false,
  occasion = "",
  boards = 1,
  method = "pick-up",
  methodChosen = false,
  whenSet = false,
  caption,
  label,
  testId,
}: {
  kind: SceneKind;
  /** guests (table / function) or people (catering) */
  count: number;
  /** the tent card's three lines */
  card: { title: string; name: string; when: string; empty?: boolean };
  /** the request was sent: the card turns; the party raises its glasses; catering plays "your place" */
  done?: boolean;
  /** table: a 9th guest tried to join */
  waiting?: boolean;
  /** function: what the party is for (a birthday brings a cake; anything else, a toast) */
  occasion?: string;
  /** catering: how many platters are on the order, how they travel, and how far the form has got */
  boards?: number;
  method?: "pick-up" | "delivery";
  methodChosen?: boolean;
  whenSet?: boolean;
  caption?: string;
  label: string;
  testId?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const figureRef = useRef<HTMLElement>(null);
  const reduced = useSyncExternalStore(reducedQ.subscribe, reducedQ.get, () => false);
  const phone = useSyncExternalStore(phoneQ.subscribe, phoneQ.get, () => false);
  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  const live = hydrated && !reduced;

  /* how many figures: the form's count for a table; a party never draws more than 14 (6 on phones) */
  const partyMax = phone ? 6 : 14;
  const drawn = kind === "function" ? Math.min(partyMax, 7 + Math.floor((count - 9) / 2.2)) : count;
  const seatMax = phone ? 4 : 8;
  const seated = kind === "catering" ? 0 : kind === "function" ? Math.min(seatMax, Math.round(drawn * 0.6)) : count;
  const standers = kind === "function" ? Math.min(phone ? PHONE_SPOTS.length : STAND_SPOTS.length, drawn - seated) : 0;

  /* arrivals and departures: worked out while rendering, from the previous count (in twos and threes) */
  const [prev, setPrev] = useState(seated);
  const [moves, setMoves] = useState<Move[]>([]);
  const [nextId, setNextId] = useState(1);
  if (seated !== prev) {
    setPrev(seated);
    if (live) {
      const added: Move[] = [];
      let id = nextId;
      if (seated > prev) {
        const walking = moves.filter((m) => m.kind === "arrive").length;
        for (let s = prev; s < seated; s++, id++) {
          const k = walking + (s - prev);
          added.push({ seat: s, kind: "arrive", delay: Math.floor(k / 3) * 1100 + (k % 3) * 180, id });
        }
      } else {
        for (let s = seated; s < prev; s++, id++) added.push({ seat: s, kind: "leave", delay: 0, id });
      }
      setNextId(id);
      setMoves([...moves.filter((m) => !added.some((a) => a.seat === m.seat)), ...added]);
    }
  }
  useEffect(() => {
    if (moves.length === 0) return;
    const ids = moves.map((m) => window.setTimeout(() => setMoves((list) => list.filter((x) => x.id !== m.id)), m.delay + (m.kind === "arrive" ? ARRIVE_MS : LEAVE_MS) + 50));
    return () => ids.forEach((t) => window.clearTimeout(t));
  }, [moves]);

  /* the party's moment: a 2s beat, four to a loop (walk in / the moment / the moment / rest) */
  const [beat, setBeat] = useState(3);
  const partying = kind === "function" && live && !done;
  useEffect(() => {
    if (!partying) return;
    const id = window.setInterval(() => setBeat((b) => (b + 1) % 4), 2000);
    return () => window.clearInterval(id);
  }, [partying, occasion]);
  const moment = partying && (beat === 1 || beat === 2);
  const birthday = occasion === "birthday";

  /* catering: which panel the camera is on follows the last thing the form told us */
  const [panel, setPanel] = useState(whenSet ? 2 : methodChosen ? 1 : 0);
  const [seen, setSeen] = useState({ boards, method, methodChosen, whenSet, done });
  const [plays, setPlays] = useState(0);
  if (seen.boards !== boards || seen.method !== method || seen.methodChosen !== methodChosen || seen.whenSet !== whenSet || seen.done !== done) {
    setSeen({ boards, method, methodChosen, whenSet, done });
    const next = done && !seen.done ? 2 : whenSet && !seen.whenSet ? 2 : seen.method !== method || seen.methodChosen !== methodChosen ? 1 : seen.boards !== boards ? 0 : panel;
    if (next !== panel || (done && !seen.done)) setPlays((n) => n + 1);
    setPanel(next);
  }
  const shownPanel = reduced || done ? 2 : panel;

  /* depth: the layers follow the pointer a little (desktop mice only; one write per frame) */
  useEffect(() => {
    const figure = figureRef.current;
    if (!figure || !live || phone) return;
    let frame = 0;
    let at = { x: 0, y: 0 };
    const paint = () => {
      frame = 0;
      figure.style.setProperty("--px", at.x.toFixed(3));
      figure.style.setProperty("--py", at.y.toFixed(3));
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const box = figure.getBoundingClientRect();
      at = { x: ((event.clientX - box.left) / box.width - 0.5) * 2, y: ((event.clientY - box.top) / box.height - 0.5) * 2 };
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const onLeave = () => {
      at = { x: 0, y: 0 };
      if (!frame) frame = requestAnimationFrame(paint);
    };
    figure.addEventListener("pointermove", onMove, { passive: true });
    figure.addEventListener("pointerleave", onLeave, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      figure.removeEventListener("pointermove", onMove);
      figure.removeEventListener("pointerleave", onLeave);
    };
  }, [live, phone]);

  const layout: Layout =
    kind === "table" ? tableLayout(Math.max(seated, 1), phone) : kind === "function" ? functionLayout(phone) : { seats: [], furniture: null, view: { x: 0, w: PANEL }, card: { x: 0, scale: 2.6 } };
  const aspect = phone ? 1.56 : 4 / 3;
  const h = layout.view.w / aspect;
  // the floor sits a little above the paper's bottom edge
  const bottom = 960 + Math.max(0, h - 780) * (kind === "table" ? 0.3 : kind === "function" ? 0.04 : 0.12);
  const viewBox = `${layout.view.x} ${bottom - h} ${layout.view.w} ${h}`;
  // one CSS pixel of pointer depth, in drawing units
  const unit = layout.view.w / (phone ? 390 : 760);
  const zoomed = kind === "function" && count > 24;

  const moveOf = (seat: number) => moves.find((m) => m.seat === seat);
  const leaving = moves.filter((m) => m.kind === "leave").map((m) => m.seat);
  const present = (i: number) => i < seated || leaving.includes(i);

  /** one seat: its chair, the guest if there is one, and what they have on the table */
  const seatEl = (seat: Seat, i: number, part: "chairs" | "guests" | "props") => {
    const tile = seat.face === 1 ? `translate(${seat.x} 0)` : `translate(${seat.x + 1024} 0) scale(-1 1)`;
    if (part === "chairs") return <g key={`c${i}`} transform={tile}>{sym("prop-chair", { transform: centred(485, 485, CHAIR_S) })}</g>;
    if (!present(i)) return null;
    const g = guestOf(i);
    const move = moveOf(i);
    const style = move ? ({ "--d": `${move.delay}ms` } as CSSProperties) : undefined;
    if (part === "props") {
      const px = seat.face === 1 ? seat.x + KNEE + 70 : seat.x + MIRROR_KNEE - 70;
      return (
        <g key={`p${i}`} className="bs-prop" data-state={move?.kind} style={style} transform={`translate(${px - 512} ${TOP - 643 - (seat.row ? 14 : 0)})`}>
          {sym(g.prop)}
        </g>
      );
    }
    const glasses = kind === "function" && (done || (moment && !birthday));
    return (
      <g key={`g${i}`} className="bs-guest" data-state={move?.kind} data-seat={i} style={style} transform={tile}>
        <g className="bs-move">
          <g className="bs-walk" transform={move?.kind === "leave" ? "translate(980 0) scale(-1 1)" : undefined}>
            {sym(`${g.who}-walk-a`, { className: "bs-wa" })}
            {sym(`${g.who}-walk-b`, { className: "bs-wb" })}
          </g>
          {sym(`${g.who}-pull-chair`, { className: "bs-pull" })}
          {sym(`${g.who}-${glasses ? "raise-glass" : g.sit}`, { className: "bs-sit" })}
        </g>
      </g>
    );
  };
  const rowOf = (row: 0 | 1, part: "chairs" | "guests" | "props") => layout.seats.map((seat, i) => (seat.row === row ? seatEl(seat, i, part) : null));
  const back = `translate(0 ${-BACK_LIFT}) translate(1200 ${BASE}) scale(${BACK_S}) translate(-1200 ${-BASE})`;

  /* the context lines behind: drawn 1536 wide, stretched across the view from the floor line */
  const ctx = (id: string, x: number, w: number, anchorY = BASE, at = BASE) => {
    const s = w / 1536;
    return <use href={`${SPRITE}#${id}`} width="1536" height="1024" transform={`translate(${x} ${at}) scale(${s}) translate(0 ${-anchorY})`} />;
  };
  const cx = layout.view.x - layout.view.w * 0.03;
  const cw = layout.view.w * 1.06;

  /* the tent card on the table: its words are live text, mirroring the form */
  const cardEl = (x: number, top: number, scale: number, flipped: boolean) => (
    <g className="bs-card" data-testid="tent-card" data-flipped={flipped || undefined} transform={`translate(${x} ${top}) scale(${scale}) translate(-510 -642)`}>
      {sym("prop-reserved-card")}
      {/* the words keep their place on the card: the turn (a CSS transform) is on the inner group */}
      <g transform="translate(510 612)">
        <g className="bs-card-text">
          <text y="-10" className="bs-card-title" data-testid="tent-title">
            {card.title}
          </text>
          <text y="5" className="bs-card-name" data-empty={card.empty || undefined} data-testid="tent-name">
            {card.name}
          </text>
          <text y="18" className="bs-card-when" data-testid="tent-when">
            {card.when}
          </text>
        </g>
      </g>
    </g>
  );

  let back0: ReactNode = null;
  let mid: ReactNode = null;
  let front: ReactNode = null;

  if (kind === "table") {
    const s = cw / 1536;
    const pendant = (id: string, px: number) => (
      // each pendant hangs from its own flex: it sways a degree, every few seconds
      <g transform={`translate(${cx} ${BASE}) scale(${s}) translate(0 ${-BASE})`}>
        <use href={`${SPRITE}#${id}`} width="1536" height="1024" className="bs-pendant" style={{ transformOrigin: `${px}px 0px` }} />
      </g>
    );
    back0 = (
      <>
        {ctx("ctx-cafe", cx, cw)}
        {pendant("ctx-pendant-a", 621)}
        {pendant("ctx-pendant-b", 1130)}
      </>
    );
    mid = (
      <>
        <g className="bs-back" data-row="1" transform={back}>
          {rowOf(1, "chairs")}
          {rowOf(1, "guests")}
        </g>
        {layout.furniture}
        {rowOf(1, "props")}
        <g data-row="0">
          {rowOf(0, "chairs")}
          {rowOf(0, "guests")}
        </g>
        {waiting && (
          <g className="bs-wait" data-testid="scene-waiting" transform={`translate(${layout.view.x + layout.view.w - 640} 0)`}>
            {sym("P2-wait")}
          </g>
        )}
      </>
    );
    front = (
      <>
        {rowOf(0, "props")}
        {cardEl(layout.card.x, TOP, layout.card.scale, done)}
      </>
    );
  }

  if (kind === "function") {
    const glasses = done || (moment && !birthday);
    const clap = moment && birthday;
    back0 = ctx("ctx-party", cx, cw);
    mid = (
      <>
        <g className="bs-back" data-row="1" data-thin={zoomed || undefined} transform={back}>
          {rowOf(1, "chairs")}
          {rowOf(1, "guests")}
        </g>
        {layout.furniture}
        {rowOf(1, "props")}
        <g data-row="0">
          {rowOf(0, "chairs")}
          {rowOf(0, "guests")}
        </g>
        {/* the standing guests, in twos and threes either side of the table */}
        {(phone ? PHONE_SPOTS : STAND_SPOTS).slice(0, standers).map(([x, face], i) => {
          const who = PEOPLE[(i + 1) % 3];
          const pose = clap ? "clap" : glasses || i % 2 ? "stand-glass" : "stand-talk";
          return standing(`${who}-${pose}`, x, face, { key: `s${i}`, className: "bs-stander", style: { "--d": `${(i % 3) * 140}ms` } as CSSProperties });
        })}
        {/* anything but a birthday: the host stands at the table's end and gives a toast */}
        {!birthday && !phone && standing(moment || done ? "P1-toast-speech" : "P1-stand-glass", 2125, -1, { key: "host", className: "bs-stander" })}
        {/* a birthday: the cake is carried in from the left... */}
        {birthday && partying && beat === 0 && (
          <g className="bs-cake-in" data-testid="scene-cake-walk" transform={`translate(${1200 - 640} 0)`}>
            {sym("S1-carry-cake")}
          </g>
        )}
      </>
    );
    front = (
      <>
        {rowOf(0, "props")}
        {/* ...and set down in the middle of the table */}
        {birthday && (moment || done) && onSurface("prop-cake-candles", 1200, TOP, 1.7, { className: "bs-pop", key: "cake" })}
        {cardEl(layout.card.x, TOP, layout.card.scale, done)}
        {/* the gifts, on the floor to the right */}
        <g transform={`translate(${(phone ? 2380 : 2810) - 517} ${BASE - 642}) translate(517 642) scale(1.6) translate(-517 -642)`}>{sym("prop-gift-pile")}</g>
      </>
    );
  }

  if (kind === "catering") {
    const shownBoards = Math.max(1, Math.min(4, boards));
    const stacks = count >= 50 ? 3 : count >= 30 ? 2 : 1;
    const kitchen = (
      <>
        <use href={`${SPRITE}#ctx-kitchen`} width="1536" height="1024" transform={`translate(0 ${COUNTER}) scale(${PANEL / 1536}) translate(0 -633)`} />
        {/* the counter's front and the floor: plain ink lines */}
        <path className="bs-rule" d={`M0 ${BASE}H${PANEL}M600 ${COUNTER + 70}V${BASE - 34}M1200 ${COUNTER + 70}V${BASE - 34}M1800 ${COUNTER + 70}V${BASE - 34}`} />
      </>
    );
    /** someone behind the counter: seen from the counter's top up */
    const behind = (id: string, x: number) => (
      <g clipPath={`url(#${uid}-counter)`}>
        <g className="bs-cook" transform={`translate(${x} 0)`}>
          {sym(id)}
        </g>
      </g>
    );
    const boardsOn = (x0: number, top: number, n: number, gap = 350) =>
      Array.from({ length: n }, (_, b) => onSurface("prop-board-full-spot", x0 + b * gap, top, 1, { className: "bs-pop", key: `b${b}`, style: { "--d": `${b * 90}ms` } as CSSProperties }));
    const panels: ReactNode[] = [
      /* 1. the kitchen: the boards go on the counter, the boxes stack up */
      <>
        <g className="bs-depth-back">{kitchen}</g>
        <g className="bs-depth-mid">{behind("S1-carry-platter", -130)}</g>
        {boardsOn(1080, COUNTER, shownBoards, 330)}
        {Array.from({ length: stacks }, (_, k) => onSurface("prop-kraft-boxes", 2290 - k * 30, COUNTER - k * 150, 1.45, { className: "bs-pop", key: `k${k}` }))}
        {cardEl(760, COUNTER, 2.2, false)}
      </>,
      /* 2. on the way: the van on the street, or a hand-over at the counter */
      method === "delivery" ? (
        <>
          <g className="bs-depth-back">
            <g className="bs-street">
              {ctx("ctx-street", 0, PANEL)}
              {ctx("ctx-street", PANEL, PANEL)}
            </g>
          </g>
          <g className="bs-depth-mid">
            <g className="bs-van" data-testid="scene-van" transform={centred(730, 1200, 1.12)}>
              <use href={`${SPRITE}#prop-van`} width="1536" height="1024" />
              {/* the driver, seen through the window */}
              <g clipPath={`url(#${uid}-window)`}>
                <g transform="translate(985 572) scale(0.62) translate(-512 -539)">{sym("S1-drive")}</g>
              </g>
              {/* Le Bon's mark, in the circle on the side */}
              <rect x="520" y="479" width="92" height="132" fill="currentColor" mask={`url(#${uid}-mark)`} />
            </g>
          </g>
        </>
      ) : (
        <>
          <g className="bs-depth-back">{kitchen}</g>
          <g className="bs-depth-mid">
            {behind("S1-hand-over-box", 620)}
            {standing("P2-reach-food", 1560, -1, { className: "bs-stander" })}
          </g>
          {onSurface("prop-kraft-boxes", 300, COUNTER, 1.5)}
          {onSurface("prop-kraft-boxes", 460, COUNTER, 1.35)}
        </>
      ),
      /* 3. your place: the garden table, everyone helping themselves */
      <>
        <g className="bs-depth-back">
          {ctx("ctx-garden", 0, PANEL)}
          <use href={`${SPRITE}#prop-house-front`} width="1536" height="1024" transform={`translate(-70 ${BASE}) scale(0.82) translate(0 ${-BASE})`} />
        </g>
        <g className="bs-depth-mid">
          {standing("P3-stand-glass", 1130, 1, { className: "bs-stander", style: { "--d": "0ms" } as CSSProperties })}
          <use href={`${SPRITE}#prop-garden-table`} width="1024" height="1024" transform="translate(1250 0)" />
          {standing("P1-reach-food", 1300, 1, { className: "bs-stander", style: { "--d": "120ms" } as CSSProperties })}
          {standing("P2-reach-food", 2240, -1, { className: "bs-stander", style: { "--d": "240ms" } as CSSProperties })}
        </g>
        {boardsOn(1730, 635, Math.min(2, shownBoards), 300)}
        {cardEl(1480, 635, 1.6, done)}
      </>,
    ];
    mid = (
      <g className="bs-pan" data-testid="scene-pan" data-panel={shownPanel} style={{ "--panel": shownPanel } as CSSProperties}>
        {panels.map((content, i) => (
          <g key={i === 2 ? `p2-${plays}` : i === 1 ? `p1-${method}` : "p0"} className="bs-panel" data-panel={i} data-on={i === shownPanel || undefined} style={{ "--i": i } as CSSProperties}>
            <g clipPath={`url(#${uid}-panel)`}>{content}</g>
          </g>
        ))}
      </g>
    );
  }

  return (
    <figure
      ref={figureRef}
      className="bscene"
      data-kind={kind}
      data-guests={count}
      data-drawn={kind === "function" ? seated + standers : undefined}
      data-done={done || undefined}
      data-zoomed={zoomed || undefined}
      data-beat={partying ? beat : undefined}
      role="img"
      aria-label={label}
      data-testid={testId}
      style={{ "--u": unit.toFixed(2) } as CSSProperties}
    >
      <svg key={kind} viewBox={viewBox} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
        <defs>
          <clipPath id={`${uid}-window`}>
            <path d="M899 429H1006L1062 560V567H899Z" />
          </clipPath>
          <clipPath id={`${uid}-panel`}>
            <rect x="0" y="-4000" width={PANEL} height="8000" />
          </clipPath>
          <clipPath id={`${uid}-counter`}>
            <rect x="-2000" y="-4000" width="8000" height={4000 + COUNTER} />
          </clipPath>
          <mask id={`${uid}-mark`} style={{ maskType: "alpha" }}>
            <image href="/brand/emblem-arch.svg" x="520" y="479" width="92" height="132" />
          </mask>
        </defs>
        {/* the party: close in on the table; a big crowd eases the camera out */}
        <g className="bs-camera" style={{ "--zoom": kind === "function" ? (zoomed || phone ? 0.97 : 1) : 1 } as CSSProperties}>
          {back0 && <g className="bs-depth-back">{back0}</g>}
          {kind === "catering" ? mid : <g className="bs-depth-mid">{mid}</g>}
          {front}
        </g>
      </svg>
      {caption && (
        <figcaption className="bscene-caption" data-testid="scene-caption">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
