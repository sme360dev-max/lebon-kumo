/**
 * The menu page's view state (search, sort, category, open item): pure helpers
 * for filtering, sorting and reading/writing the URL (?q=&sort=&cat=&item=).
 */
import type { MenuItem } from "@/lib/content";

export const SORTS = [
  ["recommended", "Recommended"],
  ["price-asc", "Price: low to high"],
  ["price-desc", "Price: high to low"],
  ["az", "A–Z"],
] as const;
export type Sort = (typeof SORTS)[number][0];

export type MenuView = { q: string; sort: Sort; cat: string; item: string };
export const defaultView: MenuView = { q: "", sort: "recommended", cat: "", item: "" };

export function parseView(search: string, isSection: (slug: string) => boolean, isItem: (id: string) => boolean): MenuView {
  const params = new URLSearchParams(search);
  const sort = params.get("sort") ?? "";
  const cat = params.get("cat") ?? "";
  const item = params.get("item") ?? "";
  return {
    q: (params.get("q") ?? "").slice(0, 60),
    sort: SORTS.some(([key]) => key === sort) ? (sort as Sort) : "recommended",
    cat: isSection(cat) ? cat : "",
    item: isItem(item) ? item : "",
  };
}

export function viewToSearch(view: MenuView): string {
  const params = new URLSearchParams();
  if (view.q.trim()) params.set("q", view.q.trim());
  if (view.sort !== "recommended") params.set("sort", view.sort);
  if (view.cat) params.set("cat", view.cat);
  if (view.item) params.set("item", view.item);
  const text = params.toString();
  return text ? `?${text}` : "";
}

/** Grouped by category only with "Recommended" and no search; otherwise one flat list. */
export const isGrouped = (view: MenuView) => view.sort === "recommended" && view.q.trim() === "";

export function matches(item: MenuItem, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return `${item.name} ${item.description} ${item.section}`.toLowerCase().includes(q);
}

export function sortItems(items: MenuItem[], sort: Sort): MenuItem[] {
  const list = [...items];
  if (sort === "price-asc") list.sort((a, b) => a.price - b.price || a.name.localeCompare(b.name));
  else if (sort === "price-desc") list.sort((a, b) => b.price - a.price || a.name.localeCompare(b.name));
  else if (sort === "az") list.sort((a, b) => a.name.localeCompare(b.name));
  return list;
}

/** Split text around the query so the matching parts can be highlighted. */
export function highlightParts(text: string, query: string): Array<{ text: string; hit: boolean }> {
  const q = query.trim();
  if (!q) return [{ text, hit: false }];
  const parts: Array<{ text: string; hit: boolean }> = [];
  const lower = text.toLowerCase();
  const needle = q.toLowerCase();
  let from = 0;
  for (let at = lower.indexOf(needle); at !== -1; at = lower.indexOf(needle, from)) {
    if (at > from) parts.push({ text: text.slice(from, at), hit: false });
    parts.push({ text: text.slice(at, at + needle.length), hit: true });
    from = at + needle.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from), hit: false });
  return parts;
}
