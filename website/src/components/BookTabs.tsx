"use client";

import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";

export type BookType = "table" | "function" | "catering";
/** the tabs, grouped: at Le Bon (a table, a function) and at your place (catering) */
const GROUPS: Array<[string, Array<[BookType, string]>]> = [
  [
    "At Le Bon",
    [
      ["table", "Table"],
      ["function", "Function"],
    ],
  ],
  ["At your place", [["catering", "Catering"]]],
];

// the tab lives in the URL (?type=table|function|catering) so it can be linked to
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  window.addEventListener("popstate", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("popstate", listener);
  };
};
const read = (): BookType => {
  const type = new URLSearchParams(window.location.search).get("type");
  return type === "function" || type === "catering" ? type : "table";
};

/** switch tab from anywhere on /book (the suggestion cards); what was typed carries over (lib/book-draft) */
export function goToBookTab(next: BookType) {
  window.history.replaceState(null, "", next === "table" ? "/book/" : `/book/?type=${next}`);
  listeners.forEach((l) => l());
  window.dispatchEvent(new Event("book:tab"));
}

/** At Le Bon: Table · Function, and At your place: Catering, at the top of /book. Table is the default. */
export function BookTabs({ table, fn, catering }: { table: ReactNode; fn: ReactNode; catering: ReactNode }) {
  const type = useSyncExternalStore(subscribe, read, () => "table" as BookType);
  // the swap animation plays only when the visitor changes tab, never on the first paint
  const [changed, setChanged] = useState(false);
  useEffect(() => {
    const onTab = () => setChanged(true);
    window.addEventListener("book:tab", onTab);
    return () => window.removeEventListener("book:tab", onTab);
  }, []);
  const choose = (next: BookType) => goToBookTab(next);
  return (
    <>
      <div className="bk-tabs" role="tablist" aria-label="What would you like to book?" data-testid="book-tabs">
        {GROUPS.map(([group, tabs]) => (
          <div key={group} className="bk-tabgroup" role="none" data-testid="book-tabgroup">
            <span className="bk-tabgroup-label" aria-hidden="true">
              {group}
            </span>
            <div className="bk-tabgroup-tabs" role="none">
              {tabs.map(([key, label]) => (
                <button key={key} type="button" role="tab" id={`book-tab-${key}`} aria-selected={type === key} aria-controls="book-panel" onClick={() => choose(key)} data-testid={`book-tab-${key}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div id="book-panel" role="tabpanel" aria-labelledby={`book-tab-${type}`} data-type={type} data-testid="book-panel">
        {/* a change of tab cross-fades and slides the new form and scene in */}
        <div key={type} className={changed ? "bk-swap" : undefined}>
          {type === "table" ? table : type === "function" ? fn : catering}
        </div>
      </div>
    </>
  );
}
