/**
 * What the café changed in the admin (Website content), laid over the JSON files in src/data.
 *
 * `npm run build` and `npm run dev` first run scripts/pull-content.mjs, which fetches the saved
 * content from the backend, prepares the uploaded photos and writes .cms/content.json. next.config.ts
 * hands that file to the code as CMS_CONTENT. The demo build and the unit tests have none: they show
 * the JSON files as they are. The result still goes through the zod checks in lib/content.ts, so
 * content that would break a page fails the build and the website online stays as it was.
 */
import type { ImageAsset } from "@/lib/content";

export type CmsValue = string | boolean | null | Array<{ days: string; open: string; close: string }>;
export type CmsImage = Omit<ImageAsset, "id">;
export type CmsContent = {
  version: string;
  /** "<file>.<path in src/data>" → its new value (cms/fields.json lists them all) */
  text: Record<string, CmsValue>;
  /** menu item id → its new name and description */
  menu: Record<string, { name?: string; description?: string }>;
  /** image id → the café's own photo ("dish--<menu item id>" for the menu) */
  images: Record<string, CmsImage>;
};

const EMPTY: CmsContent = { version: "", text: {}, menu: {}, images: {} };

const raw = process.env.CMS_CONTENT;
export const cms: CmsContent = raw ? { ...EMPTY, ...(JSON.parse(raw) as Partial<CmsContent>) } : EMPTY;

type Node = Record<string, unknown>;

/** `json` with the café's changes for this file ("business", "site", "copy"). The original is never touched. */
export function withCms<T>(file: string, json: T, content: CmsContent = cms): T {
  const changes = Object.entries(content.text).filter(([key]) => key.startsWith(`${file}.`));
  if (changes.length === 0) return json;
  const out = structuredClone(json);
  for (const [key, value] of changes) {
    const path = key.slice(file.length + 1).split(".");
    const last = path.pop() as string;
    let node: Node | undefined = out as Node;
    for (const step of path) node = node?.[step] as Node | undefined;
    // a key this version of the website doesn't have (the admin is newer, or older): left alone
    if (!node || typeof node !== "object" || !(last in node)) continue;
    node[last] = value;
  }
  return out;
}

export const cmsImage = (id: string, content: CmsContent = cms): ImageAsset | undefined => (content.images[id] ? { id, ...content.images[id] } : undefined);
