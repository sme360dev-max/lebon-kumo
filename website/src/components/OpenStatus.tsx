"use client";

import { useSyncExternalStore } from "react";
import { business } from "@/lib/content";
import { type OpenStatus as Status, openStatus } from "@/lib/hours";

// one shared minute tick; the value is the current minute so React only re-renders when it changes
const subscribe = (listener: () => void) => {
  const id = window.setInterval(listener, 20_000);
  return () => window.clearInterval(id);
};
const minuteNow = () => Math.floor(Date.now() / 60_000);

/** The current time to the minute, or null before hydration (the page is pre-built). */
export function useNow(): Date | null {
  const minute = useSyncExternalStore(subscribe, minuteNow, () => 0);
  return minute === 0 ? null : new Date(minute * 60_000);
}

/** The open/closed status right now in Adelaide, or null before hydration. */
export function useOpenStatus(): Status | null {
  const now = useNow();
  return now ? openStatus(now, business.opens, business.closes) : null;
}

/** "Open today · 7:30am–4pm" / "Closed for today · opens 7:30am tomorrow": plain text, no dot, no colour. */
export function OpenStatusLine({ className = "" }: { className?: string }) {
  const status = useOpenStatus();
  return (
    <p className={`open-status ${className}`} data-testid="open-status" data-open={status ? status.open : undefined} aria-live="polite">
      {status ? (
        <>
          <strong>{status.headline}</strong>
          <span aria-hidden="true"> · </span>
          {status.detail}
        </>
      ) : (
        business.hours
      )}
    </p>
  );
}
