"use client";

import { useEffect } from "react";
import { live, wakeBackend } from "@/lib/api";
import { loadLiveMenu, syncAccount } from "@/lib/store";

/**
 * Live mode only (lib/api): when a page opens, wake the backend, load today's prices and
 * availability, and refresh the signed-in member's Passport, bookings and orders. It does it
 * again when the visitor comes back to the tab. Renders nothing.
 */
export function LiveSync() {
  useEffect(() => {
    if (!live) return;
    wakeBackend();
    void loadLiveMenu();
    void syncAccount();
    const onVisible = () => {
      if (document.visibilityState === "visible") void syncAccount();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);
  return null;
}
