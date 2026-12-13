"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { type MenuItem, type MenuSection, copy } from "@/lib/content";
import { type MenuView, type Sort, SORTS, defaultView, highlightParts, isGrouped, matches, parseView, sortItems, viewToSearch } from "@/lib/menu-view";
import { Picture } from "@/components/Picture";
import { AddButton } from "@/components/AddButton";
import { LivePrice } from "@/components/LivePrice";
import { ItemSheet } from "@/components/ItemSheet";
import { IconClose, IconSearch } from "@/components/Icons";

/* ───────────── view state, mirrored in the URL (?q=&sort=&cat=&item=) ───────────── */

function createViewStore(read: () => MenuView) {
  let view = typeof window === "undefined" ? defaultView : read();
  let timer = 0;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());
  const write = (push: boolean) => {
    const url = window.location.pathname + viewToSearch(view);
    try {
      if (push) window.history.pushState(null, "", url);
      else window.history.replaceState(null, "", url);
    } catch {
      /* the browser is rate-limiting history writes: the view still works, the URL catches up */
    }
  };
  return {
    get: () => view,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      const onPop = () => {
        view = read();
        listener();
      };
      window.addEventListener("popstate", onPop);
      return () => {
        listeners.delete(listener);
        window.removeEventListener("popstate", onPop);
      };
    },
    /** `push` adds a history entry (opening an item), otherwise the URL is replaced, lightly debounced. */
    set: (patch: Partial<MenuView>, push = false) => {
      view = { ...view, ...patch };
      emit();
      window.clearTimeout(timer);
      if (push) write(true);
      else timer = window.setTimeout(() => write(false), 200);
    },
  };
}

const noSubscription = () => () => {};

const Mark = ({ text, query }: { text: string; query: string }) => (
  <>
    {highlightParts(text, query).map((part, i) =>
      part.hit ? (
        <mark key={i} className="mrow-hit">
          {part.text}
        </mark>
      ) : (
        part.text
      ),
    )}
  </>
);

/* ───────────── one item row: the same everywhere ───────────── */

function Row({ item, query, showCategory, onOpen }: { item: MenuItem; query: string; showCategory: boolean; onOpen: (id: string) => void }) {
  return (
    <article className="mrow" data-item={item.id} data-section={item.sectionSlug} data-price={item.price} data-photo={Boolean(item.photo)}>
      <div className="mrow-body">
        {showCategory && <p className="mrow-cat">{item.section}</p>}
        <div className="mrow-head">
          <h3 className="mrow-name">
            <button type="button" className="mrow-open" onClick={() => onOpen(item.id)} aria-haspopup="dialog" data-testid={`open-${item.id}`}>
              <Mark text={item.name} query={query} />
            </button>
          </h3>
          <span className="mrow-price price">
            <LivePrice id={item.id} price={item.price} />
          </span>
        </div>
        {item.description && (
          <p className="mrow-desc">
            <Mark text={item.description} query={query} />
          </p>
        )}
        <AddButton id={item.id} name={item.name} variant="text" className="mrow-add" />
      </div>
      {item.photo && (
        <div className="mrow-thumb" aria-hidden="true">
          <Picture image={item.photo} sizes="96px" alt="" />
        </div>
      )}
    </article>
  );
}

/* ───────────── the menu ───────────── */

export function MenuApp({ sections, signatures }: { sections: MenuSection[]; signatures: MenuItem[] }) {
  const allItems = useMemo(() => sections.flatMap((section) => section.items), [sections]);
  const [store] = useState(() =>
    createViewStore(() =>
      parseView(
        window.location.search,
        (slug) => sections.some((section) => section.slug === slug),
        (id) => allItems.some((item) => item.id === id),
      ),
    ),
  );
  const view = useSyncExternalStore(store.subscribe, store.get, () => defaultView);
  const ready = useSyncExternalStore(noSubscription, () => true, () => false);
  const grouped = isGrouped(view);
  const query = view.q.trim();

  const rootRef = useRef<HTMLDivElement>(null);
  const chipsNavRef = useRef<HTMLElement>(null);
  const chipsRef = useRef<HTMLUListElement>(null);
  const [spy, setSpy] = useState(sections[0]?.slug ?? "");
  const [chipEdges, setChipEdges] = useState({ start: true, end: false });

  const matching = useMemo(() => allItems.filter((item) => matches(item, query)), [allItems, query]);
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of matching) map.set(item.sectionSlug, (map.get(item.sectionSlug) ?? 0) + 1);
    return map;
  }, [matching]);
  const flat = useMemo(
    () => sortItems(view.cat ? matching.filter((item) => item.sectionSlug === view.cat) : matching, view.sort),
    [matching, view.cat, view.sort],
  );
  const shown = grouped ? allItems.length : flat.length;
  const active = grouped ? spy : view.cat;
  const openItem = allItems.find((item) => item.id === view.item);

  /** Where the page's sticky top edge ends: under the phone / tablet chip row, or under the floating
   *  nav pill on desktop (where the sidebar is sticky instead). */
  const stickyLine = () => {
    const chips = chipsNavRef.current;
    if (chips && getComputedStyle(chips).display !== "none") return Math.max(0, chips.getBoundingClientRect().bottom);
    return window.innerWidth >= 768 ? 92 : 0;
  };

  const scrollToSection = (slug: string, behavior: ScrollBehavior = "smooth") => {
    const target = slug ? document.getElementById(slug) : rootRef.current?.querySelector<HTMLElement>(".mlist");
    if (!target) return;
    const offset = stickyLine() + 16;
    window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - offset, behavior });
  };

  // a category: scroll to it in the grouped menu, filter by it in a flat list
  const chooseCategory = (slug: string) => {
    store.set({ cat: slug });
    if (grouped) {
      if (slug) setSpy(slug);
      scrollToSection(slug);
    } else scrollToSection("");
  };

  // ?cat= on load: land on that category
  useEffect(() => {
    const { cat } = store.get();
    if (cat && isGrouped(store.get())) {
      const id = window.setTimeout(() => scrollToSection(cat, "instant" as ScrollBehavior), 60);
      return () => window.clearTimeout(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // scroll-spy: the category under the toolbar is the current one
  useEffect(() => {
    if (!grouped) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = stickyLine() + 40;
      let current = sections[0]?.slug ?? "";
      for (const section of sections) {
        const el = document.getElementById(section.slug);
        if (el && el.getBoundingClientRect().top <= line) current = section.slug;
      }
      setSpy(current);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.cancelAnimationFrame(frame);
    };
  }, [grouped, sections]);

  // the chip row: keep the current chip in view, and fade whichever edge has more to scroll
  useEffect(() => {
    const row = chipsRef.current;
    if (!row) return;
    const chip = row.querySelector<HTMLElement>('[aria-current="true"]');
    if (chip && row.clientWidth > 0) {
      row.scrollTo({ left: chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2, behavior: "smooth" });
    }
  }, [active]);
  useEffect(() => {
    const row = chipsRef.current;
    if (!row) return;
    const update = () => setChipEdges({ start: row.scrollLeft <= 2, end: row.scrollLeft + row.clientWidth >= row.scrollWidth - 2 });
    update();
    row.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      row.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  const categoryButtons = (prefix: string) => (
    <>
      <li>
        <button type="button" className="mcat" aria-current={(!grouped && !view.cat) || undefined} onClick={() => chooseCategory("")} data-testid={`${prefix}-all`}>
          <span>All</span>
          <span className="mcat-count">{matching.length}</span>
        </button>
      </li>
      {sections.map((section) => {
        const count = counts.get(section.slug) ?? 0;
        return (
          <li key={section.slug}>
            <button
              type="button"
              className="mcat"
              aria-current={active === section.slug || undefined}
              disabled={count === 0}
              onClick={() => chooseCategory(section.slug)}
              data-testid={`${prefix}-${section.slug}`}
            >
              <span>{section.name}</span>
              <span className="mcat-count">{count}</span>
            </button>
          </li>
        );
      })}
    </>
  );

  return (
    <div ref={rootRef} className="mapp" data-testid="menu-explorer" data-mode={grouped ? "grouped" : "flat"} data-ready={ready || undefined}>
      {/* signatures: the house favourites, as a slim snap row */}
      <section className="msig container" aria-labelledby="signatures-title">
        <h2 id="signatures-title" className="msig-title">
          {copy.menu.signatures}
        </h2>
        <ul className="msig-row" data-testid="signatures">
          {signatures.map((item) => (
            <li key={item.id}>
              <button type="button" className="msig-card" onClick={() => store.set({ item: item.id }, true)} aria-haspopup="dialog" data-testid={`signature-${item.id}`}>
                {item.photo && <Picture image={item.photo} sizes="200px" alt="" className="msig-photo" eager />}
                <span className="msig-name">{item.name}</span>
                <span className="msig-price price">
                  <LivePrice id={item.id} price={item.price} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* the toolbar (search, sort, count) scrolls away with the page; on small screens the category
          chips under it stick to the top (below the nav pill when it floats there) */}
      <div className="mtool" data-testid="menu-toolbar">
        <div className="container mtool-inner">
          <div className="msearch">
            <IconSearch size={18} className="msearch-icon" />
            <input
              type="search"
              className="msearch-input"
              placeholder="Search dishes, drinks…"
              aria-label="Search the menu"
              value={view.q}
              onChange={(event) => store.set({ q: event.target.value.slice(0, 60) })}
              data-testid="menu-search"
              enterKeyHint="search"
              autoComplete="off"
            />
            {view.q && (
              <button type="button" className="msearch-clear" onClick={() => store.set({ q: "" })} aria-label="Clear search">
                <IconClose size={14} />
              </button>
            )}
          </div>
          <label className="msort">
            <span className="sr-only">Sort the menu</span>
            <select value={view.sort} onChange={(event) => store.set({ sort: event.target.value as Sort })} data-testid="menu-sort">
              {SORTS.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <p className="mcount" aria-live="polite" data-testid="menu-count">
            {grouped ? `${shown} items` : `${shown} ${shown === 1 ? "result" : "results"}`}
          </p>
        </div>
      </div>
      <nav ref={chipsNavRef} className="mchips" aria-label="Menu categories" data-testid="menu-chips" data-at-start={chipEdges.start || undefined} data-at-end={chipEdges.end || undefined}>
        <ul ref={chipsRef} className="mchips-row">
          {categoryButtons("chip")}
        </ul>
      </nav>

      <div className="container mlayout">
        <nav className="mside" aria-label="Menu categories" data-testid="menu-sidebar">
          <ul>{categoryButtons("cat")}</ul>
        </nav>

        <div className="mlist" id="menu-list">
          {grouped ? (
            sections.map((section) => (
              <section key={section.slug} id={section.slug} className="mgroup menu-section" aria-labelledby={`${section.slug}-title`}>
                <div className="mgroup-head">
                  <h2 id={`${section.slug}-title`} className="mgroup-title">
                    {section.name}
                  </h2>
                  <span className="mgroup-count">{section.items.length}</span>
                </div>
                <div className="mrows">
                  {section.items.map((item) => (
                    <Row key={item.id} item={item} query="" showCategory={false} onOpen={(id) => store.set({ item: id }, true)} />
                  ))}
                </div>
              </section>
            ))
          ) : flat.length > 0 ? (
            <div className="mrows mrows--flat" data-testid="menu-flat">
              {flat.map((item) => (
                <Row key={item.id} item={item} query={query} showCategory onOpen={(id) => store.set({ item: id }, true)} />
              ))}
            </div>
          ) : (
            <div className="mempty" data-testid="menu-empty">
              <p className="mempty-title">Nothing on the menu matches &ldquo;{query}&rdquo;.</p>
              <p>Try a dish, a drink or an ingredient, like eggs, matcha or falafel.</p>
              <button type="button" className="pill pill-ink" onClick={() => store.set({ q: "", cat: "" })} data-testid="clear-search">
                Clear search
              </button>
            </div>
          )}
        </div>
      </div>

      {openItem && <ItemSheet key={openItem.id} item={openItem} onClose={() => store.set({ item: "" })} />}
    </div>
  );
}
