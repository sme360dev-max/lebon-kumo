import { GENERIC, SEAL_BOX, SEAL_STROKE, sealId, sealPaths, sealSpec } from "@/lib/seal";

/**
 * The Le Bon Seal (lib/seal.ts), drawn in the current colour: a member's own seal from their name, or
 * the generic one (no monogram: the caller puts Le Bon's mark in its centre).
 * With `draw`, new lines draw themselves (stroke-dashoffset, CSS): each group of lines is keyed by what
 * it depends on, so only the groups that differ redraw when the name changes.
 * `compact` is the seal at avatar size: the outer ring, a plain star and a larger monogram (the woven
 * work would not survive 40 pixels).
 */
export function Seal({ name = "", generic, draw, compact, className = "" }: { name?: string; generic?: boolean; draw?: boolean; compact?: boolean; className?: string }) {
  const spec = generic ? GENERIC : sealSpec(name);
  const letters = [...spec.monogram].length;
  const stroke = compact ? SEAL_STROKE * 2.4 : SEAL_STROKE;
  return (
    <svg viewBox={`0 0 ${SEAL_BOX} ${SEAL_BOX}`} className={`seal ${className}`} data-seal={sealId(spec)} data-draw={draw || undefined} aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
        {sealPaths(spec, compact).map((path) => (
          <path key={path.key} d={path.d} pathLength={path.id === "dots" ? undefined : 1} className={path.id === "dots" ? "seal-dots" : "seal-line"} strokeWidth={path.weight ? stroke * path.weight : undefined} />
        ))}
      </g>
      {spec.monogram && (
        <text key={spec.monogram} x="100" y="100" dy="0.36em" textAnchor="middle" className="seal-mono" fontSize={compact ? (letters > 1 ? 40 : 52) : letters > 1 ? 16 : 21}>
          {spec.monogram}
        </text>
      )}
    </svg>
  );
}
