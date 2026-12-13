"use client";

import { useEffect, useRef } from "react";
import { type ImageAsset, business, copy } from "@/lib/content";
import { WEEKDAYS, adelaideClock, formatClock, formatShort } from "@/lib/hours";
import { useNow, useOpenStatus } from "@/components/OpenStatus";
import { Picture } from "@/components/Picture";

/** The very large "Open today" / "Closed for today", in Adelaide time, with the hours on the same baseline. Plain text. */
export function VisitStatus() {
  const status = useOpenStatus();
  // before the visitor's clock is known: the hours, when every day has the same
  const [first] = business.week;
  const daily = business.hours.startsWith("Open daily") && first;
  return (
    <p className="vstatus" data-testid="visit-status" data-open={status ? status.open : undefined} aria-live="polite">
      <span className="vstatus-word">{status ? status.headline : daily ? "Open daily" : "Opening hours"}</span>
      <span className="vstatus-detail">{status ? status.detail : daily ? `${formatShort(daily.opens)}–${formatShort(daily.closes)}` : business.hours}</span>
    </p>
  );
}

const DayHours = ({ day }: { day: (typeof business.week)[number] }) => (day ? `${formatClock(day.opens)} – ${formatClock(day.closes)}` : "Closed");

/** Seven days of hours, with today (in Adelaide) highlighted. */
export function HoursTable() {
  const now = useNow();
  const today = now ? adelaideClock(now).weekday : -1;
  return (
    <table className="vhours" data-testid="hours-table">
      <caption className="sr-only">Opening hours</caption>
      <tbody>
        {WEEKDAYS.map((day, i) => (
          <tr key={day} data-today={i === today || undefined} aria-current={i === today ? "date" : undefined}>
            <th scope="row">
              {day}
              {i === today && <span className="vhours-today">Today</span>}
            </th>
            {/* Instagram hours: confirm with the venue before launch */}
            <td>
              <DayHours day={business.week[i]} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* The sketch is 1000 x 400. Lower North East Rd runs south-west to north-east, so north is up. */
const ROAD = "M-30 344C150 322 318 272 506 236S846 164 1030 118";
const ROUTE = "M-30 344C150 322 318 272 506 236Q548 224 566 194";
/** where the route ends and the pin stands, in percent of the sketch */
export const PIN = { left: 56.6, top: 48.5 };

/**
 * A hand-drawn style map, not to scale: Lower North East Rd, the Dernancourt
 * Shopping Centre block (with Coles inside it), unlabelled neighbouring
 * blocks and side streets for context, a compass, and the pin at Shop 29.
 * When it scrolls into view the route draws along the road, the pin drops and
 * the labels fade in. Hover or focus on the pin shows the storefront.
 * No car park is drawn: the photos don't show one clearly enough to place it.
 */
export function VisitMap({ photo }: { photo: ImageAsset }) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          root.dataset.drawn = "";
          io.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(root);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={rootRef} className="vmap" data-testid="visit-map">
     <div className="vmap-sheet">
      <svg
        viewBox="0 0 1000 400"
        className="vmap-svg"
        role="img"
        aria-label="A sketch map: Le Bon is at Shop 29, on the corner of Dernancourt Shopping Centre, on Lower North East Rd"
      >
        <defs>
          <filter id="sketch" x="-2%" y="-2%" width="104%" height="104%">
            <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="11" result="wobble" />
            <feDisplacementMap in="SourceGraphic" in2="wobble" scale="5" />
          </filter>
          {/* soft paper: a fine grain over the whole sheet */}
          <filter id="map-paper" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" seed="5" />
            <feColorMatrix values="0 0 0 0 0.08  0 0 0 0 0.15  0 0 0 0 0.23  0 0 0 0.22 0" />
          </filter>
          <pattern id="map-hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
            <path d="M0 0v9" stroke="#14273a" strokeOpacity="0.1" strokeWidth="1.2" />
          </pattern>
          <path id="road-label-path" d="M96 312C232 282 356 250 500 222" />
        </defs>
        <rect width="1000" height="400" fill="#eaf2f8" />

        <g filter="url(#sketch)" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {/* neighbouring blocks and side streets, unlabelled: context only */}
          <g fill="#dfeaf2" stroke="#14273a" strokeOpacity="0.14" strokeWidth="1.5">
            <path d="M-20 60l150-22 26 96-160 38z" />
            <path d="M-20 196l166-40 18 70-170 54z" />
            <path d="M640 12l150-20 30 104-152 34z" />
            <path d="M826 -6l190-24 0 96-168 34z" />
            <path d="M150 368l190-58 24 74-180 40z" />
            <path d="M392 304l176-46 30 92-178 56z" />
            <path d="M620 250l168-40 32 112-166 60z" />
            <path d="M846 198l170-38 0 150-140 44z" />
          </g>
          <g stroke="#fff" strokeWidth="13">
            <path d="M176 -10l40 150" />
            <path d="M606 -10l40 190" />
            <path d="M812 -10l34 170" />
            <path d="M356 290l34 130" />
            <path d="M590 244l40 170" />
            <path d="M818 196l40 210" />
          </g>
          {/* the shopping centre block, with Coles inside it */}
          <path d="M214 62l318-30 40 132-326 64z" fill="#cfe1ee" stroke="#14273a" strokeOpacity="0.6" strokeWidth="2.5" />
          <path d="M214 62l318-30 40 132-326 64z" fill="url(#map-hatch)" />
          <path d="M236 82l124-12 18 86-122 22z" fill="#eef5fa" stroke="#14273a" strokeOpacity="0.4" strokeWidth="1.6" />
          {/* Lower North East Rd */}
          <path d={ROAD} stroke="#14273a" strokeOpacity="0.5" strokeWidth="50" />
          <path d={ROAD} stroke="#fff" strokeWidth="45" />
          <path d={ROAD} stroke="#14273a" strokeOpacity="0.28" strokeWidth="2" strokeDasharray="16 14" />
          {/* the way in */}
          <path className="vmap-route" d={ROUTE} pathLength={1} stroke="#2f6e99" strokeWidth="6" data-testid="map-route" />
        </g>
        <rect width="1000" height="400" filter="url(#map-paper)" opacity="0.5" pointerEvents="none" />

        <g className="vmap-labels">
          <text className="vmap-label vmap-label--road">
            <textPath href="#road-label-path" startOffset="50%" textAnchor="middle">
              Lower North East Rd
            </textPath>
          </text>
          <text className="vmap-label vmap-label--block" x="458" y="104" textAnchor="middle">
            <tspan x="458">Dernancourt</tspan>
            <tspan x="458" dy="24">
              Shopping Centre
            </tspan>
          </text>
          <text className="vmap-label vmap-label--coles" x="306" y="130" textAnchor="middle" data-testid="map-coles">
            Coles
          </text>
          <text className="vmap-label vmap-label--pin" x="598" y="140">
            <tspan x="598">Le Bon</tspan>
            <tspan x="598" dy="21" className="vmap-label-sub">
              Shop 29
            </tspan>
          </text>
        </g>

        {/* a small compass rose */}
        <g className="vmap-compass" transform="translate(934 62)" data-testid="map-compass">
          <circle r="26" fill="#f4f8fb" stroke="#14273a" strokeOpacity="0.3" />
          <path d="M0 -20l6 20-6-5-6 5z" fill="#14273a" />
          <path d="M0 20l6-20-6 5-6-5z" fill="#14273a" fillOpacity="0.25" />
          <text y="-30" textAnchor="middle">
            N
          </text>
        </g>
        <text className="vmap-scale" x="980" y="386" textAnchor="end">
          Map not to scale
        </text>
      </svg>

      {/* the pin: a real button over the sketch, with a mini card */}
      <div className="vmap-pin-wrap" style={{ left: `${PIN.left}%`, top: `${PIN.top}%` }}>
        <button type="button" className="vmap-pin" aria-label="Le Bon, Shop 29: show the storefront" aria-describedby="map-card" data-testid="map-pin">
          <svg viewBox="0 0 40 52" aria-hidden="true">
            <path d="M20 51C9 36 2 28 2 19a18 18 0 0 1 36 0c0 9-7 17-18 32z" fill="#14273a" />
            <circle cx="20" cy="19" r="7" fill="#a9cce3" />
          </svg>
        </button>
        <div id="map-card" className="vmap-card" role="tooltip" data-testid="map-card">
          <Picture image={photo} sizes="220px" alt={photo.alt} />
          <p>
            <b>Le Bon Coffee House &amp; Bar</b>
            {business.addressLines[0]}, {copy.visit.spot}
          </p>
        </div>
      </div>
     </div>
    </div>
  );
}
