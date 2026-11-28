import type { ReactNode } from "react";
import { STAMPS_FOR_REWARD, type StampEntry, mrzLine, passportNumber } from "@/lib/passport";
import { PassportStamp, stampDate } from "@/components/PassportStamp";

/**
 * The Le Bon Passport's pieces, shared by the booklet on /passport
 * (PassportBook) and the one on /login and /signup (AuthPassport): the same
 * cover, identity page, stamp page and ink, so both look exactly alike.
 * Markup and class names are the booklet's own (app/passport.css).
 */

/** Uneven ink for the stamps (the #ink-rough filter PassportStamp uses). */
export function InkDefs() {
  return (
    <svg width="0" height="0" className="pdefs" aria-hidden="true">
      <defs>
        <filter id="ink-rough" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.6" result="rough" />
          <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.7 1.65" result="holes" />
          <feComposite in="rough" in2="holes" operator="in" />
        </filter>
      </defs>
    </svg>
  );
}

/** The cover: navy leather, gold foil LE BON, the embossed emblem, PASSPORT. */
export function PassportCover() {
  return (
    <div className="pcover">
      <span className="pcover-grain" aria-hidden="true" />
      <p className="pcover-foil pcover-title">Le Bon</p>
      <span className="pcover-emblem mark mark-emblem" aria-hidden="true" />
      <p className="pcover-foil pcover-word">Passport</p>
      <span className="pcover-sheen" aria-hidden="true" />
    </div>
  );
}

/**
 * The identity page. `holderField` is what sits in the Holder row (an input on
 * /passport, typed text on /signup); `birthday` adds a Date of birth row.
 */
export function PassportIdentity({
  holder,
  issued,
  holderField,
  birthday,
}: {
  holder: string;
  issued: string;
  holderField: ReactNode;
  birthday?: ReactNode;
}) {
  return (
    <div className="ppage ppage--identity">
      <svg className="pguilloche" viewBox="0 0 300 420" preserveAspectRatio="none" aria-hidden="true">
        {Array.from({ length: 14 }, (_, i) => (
          <path key={i} d={`M-10 ${40 + i * 26}C60 ${10 + i * 26} 110 ${80 + i * 26} 160 ${44 + i * 26}S250 ${6 + i * 26} 310 ${46 + i * 26}`} />
        ))}
        {Array.from({ length: 9 }, (_, i) => (
          <ellipse key={`e${i}`} cx="222" cy="120" rx={16 + i * 9} ry={30 + i * 7} transform={`rotate(${i * 20} 222 120)`} />
        ))}
      </svg>
      <p className="ppage-head">
        <span>Passport · Le Bon Coffee House &amp; Bar</span>
      </p>
      <div className="pid">
        <span className="pid-photo mark mark-emblem" aria-hidden="true" />
        <dl className="pid-fields">
          <div>
            <dt>
              <label htmlFor="passport-holder">Holder</label>
            </dt>
            <dd>{holderField}</dd>
          </div>
          {birthday !== undefined && (
            <div>
              <dt>Date of birth</dt>
              <dd data-testid="passport-birthday">{birthday}</dd>
            </div>
          )}
          <div>
            <dt>Passport no.</dt>
            <dd data-testid="passport-number">{issued ? passportNumber(holder, issued) : "LB-0000-0000"}</dd>
          </div>
          <div>
            <dt>Issued</dt>
            <dd data-testid="passport-issued">{issued ? stampDate(issued) : "—"}</dd>
          </div>
          <div>
            <dt>Place</dt>
            <dd>DERNANCOURT, SA</dd>
          </div>
        </dl>
      </div>
      <p className="pmrz" data-testid="mrz" aria-label="Machine-readable line">
        {mrzLine(holder)}
        <br />
        {(issued ? passportNumber(holder, issued) : "LB-0000-0000").replace(/-/g, "<").padEnd(30, "<")}
      </p>
    </div>
  );
}

/** One stamp page: two slots, the stamper coming down on `just` while it lands. */
export function StampPage({
  page,
  entries,
  just,
  book,
  foot = "LE BON · DERNANCOURT, SA",
}: {
  page: number;
  entries: Array<StampEntry | undefined>;
  just: number;
  book: number;
  foot?: string;
}) {
  const slots = [page * 2 - 1, page * 2];
  return (
    <div className="ppage ppage--stamps" data-shake={slots.includes(just) || undefined}>
      <p className="ppage-head">
        <span>Visas · Stamps</span>
        <span>{page} / 4</span>
      </p>
      <ol className="pslots">
        {slots.map((n) => {
          const entry = entries[n - 1];
          return (
            <li key={n} className="pslot" data-slot={n} data-filled={Boolean(entry)} data-reward={n === STAMPS_FOR_REWARD || undefined}>
              {entry ? (
                <PassportStamp entry={entry} index={n - 1} book={book} className={n === just ? "pstamp--in" : ""} />
              ) : (
                <span className="pslot-empty" aria-hidden="true">
                  {n === STAMPS_FOR_REWARD ? "Free coffee" : String(n).padStart(2, "0")}
                </span>
              )}
              {n === just && (
                <span className="pstamper" aria-hidden="true">
                  <span className="pstamper-knob" />
                  <span className="pstamper-base" />
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p className="ppage-foot">{foot}</p>
    </div>
  );
}
