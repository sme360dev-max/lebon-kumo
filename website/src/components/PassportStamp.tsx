import type { StampEntry } from "@/lib/passport";

const INKS = ["#14273a", "#2f6e99", "#a8483f"];
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/** "2026-11-27" → "27 NOV 2026" */
export function stampDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return y && m && d ? `${String(d).padStart(2, "0")} ${MONTHS[m - 1]} ${y}` : "";
}

/** A small stable hash, so each stamp keeps its own tilt and ink between visits. */
function hash(text: string): number {
  let h = 7;
  for (const char of text) h = (h * 31 + char.charCodeAt(0)) % 9973;
  return h;
}

export function stampLook(entry: StampEntry, index: number, book: number) {
  const h = hash(`${entry.item}|${entry.date}|${index}|${book}`);
  return {
    shape: (["circle", "rect", "octagon", "oval"] as const)[index % 4],
    ink: INKS[(index + book + (h % 2)) % INKS.length],
    rotation: (h % 25) - 12, // -12° … +12°
  };
}

/**
 * One visa-style stamp: a circle, rounded rectangle, octagon or oval with the
 * item bought, DERNANCOURT and the date, in navy, blue or muted red ink. The
 * shared #ink-rough filter (PassportBook) gives it an uneven, inked edge.
 */
export function PassportStamp({ entry, index, book, className = "" }: { entry: StampEntry; index: number; book: number; className?: string }) {
  const { shape, ink, rotation } = stampLook(entry, index, book);
  const item = entry.item.toUpperCase();
  const date = stampDate(entry.date);
  const itemSize = Math.max(8.5, Math.min(15, 190 / Math.max(item.length, 8)));
  const id = `stamp-${book}-${index}`;
  return (
    <svg
      viewBox="0 0 200 150"
      className={`pstamp ${className}`}
      style={{ ["--rot" as string]: `${rotation}deg`, color: ink }}
      role="img"
      aria-label={`Stamp ${index + 1}: ${entry.item}, Dernancourt, ${date}`}
      data-shape={shape}
      data-testid={`stamp-${index + 1}`}
    >
      <g fill="none" stroke="currentColor" filter="url(#ink-rough)">
        {shape === "circle" && (
          <>
            <circle cx="100" cy="75" r="68" strokeWidth="3" />
            <circle cx="100" cy="75" r="61" strokeWidth="1" />
            <circle cx="100" cy="75" r="36" strokeWidth="1" strokeDasharray="2 4" />
            <path id={`${id}-top`} d="M52 75a48 48 0 0 1 96 0" stroke="none" />
            <path id={`${id}-bottom`} d="M44 75a56 56 0 0 0 112 0" stroke="none" />
            <text fill="currentColor" stroke="none" fontSize={Math.min(itemSize, 12)} fontWeight="700" letterSpacing="1.5" textAnchor="middle">
              <textPath href={`#${id}-top`} startOffset="50%">
                {item}
              </textPath>
            </text>
            <text fill="currentColor" stroke="none" fontSize="9" fontWeight="600" letterSpacing="2.5" textAnchor="middle">
              <textPath href={`#${id}-bottom`} startOffset="50%">
                DERNANCOURT
              </textPath>
            </text>
            <text x="100" y="73" fill="currentColor" stroke="none" fontSize="12" fontWeight="700" letterSpacing="1" textAnchor="middle">
              {date.slice(0, 6)}
            </text>
            <text x="100" y="88" fill="currentColor" stroke="none" fontSize="11" fontWeight="600" letterSpacing="2" textAnchor="middle">
              {date.slice(7)}
            </text>
          </>
        )}
        {shape === "rect" && (
          <>
            <rect x="8" y="22" width="184" height="106" rx="12" strokeWidth="3" />
            <rect x="15" y="29" width="170" height="92" rx="7" strokeWidth="1" />
            <path d="M30 86h140" strokeWidth="1" strokeDasharray="3 3" />
          </>
        )}
        {shape === "octagon" && (
          <>
            <path d="M52 14h96l38 38v46l-38 38H52L14 98V52z" strokeWidth="3" />
            <path d="M56 23h88l33 33v38l-33 33H56L23 94V56z" strokeWidth="1" />
            <path d="M44 88h112" strokeWidth="1" />
          </>
        )}
        {shape === "oval" && (
          <>
            <ellipse cx="100" cy="75" rx="94" ry="60" strokeWidth="3" />
            <ellipse cx="100" cy="75" rx="86" ry="52" strokeWidth="1" />
            <path d="M40 88h120" strokeWidth="1" strokeDasharray="1 3" />
          </>
        )}
        {shape !== "circle" && (
          <g fill="currentColor" stroke="none" textAnchor="middle">
            <text x="100" y="58" fontSize="8.5" fontWeight="600" letterSpacing="3">
              LE BON · DERNANCOURT
            </text>
            <text x="100" y="79" fontSize={itemSize} fontWeight="700" letterSpacing="1">
              {item}
            </text>
            <text x="100" y="106" fontSize="11" fontWeight="600" letterSpacing="2.5">
              {date}
            </text>
          </g>
        )}
      </g>
    </svg>
  );
}
