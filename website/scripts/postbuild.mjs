/**
 * Runs after `next build`.
 *
 * The static export writes each route's page-segment payload to a nested path
 *   out/menu/__next.menu/__PAGE__.txt
 * but the client router prefetches it at a flat one
 *   /menu/__next.menu.__PAGE__.txt
 * On a plain static host (Cloudflare Pages, `serve`) that is a 404 on every
 * link prefetch. This copies each nested payload to the flat name it is
 * requested by, so prefetching works with no server rewrites.
 */
import { copyFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "out");
let copied = 0;

async function flatten(dir, prefix) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const name = `${prefix}.${entry.name}`;
    if (entry.isDirectory()) await flatten(path.join(dir, entry.name), name);
    else {
      await copyFile(path.join(dir, entry.name), `${name}`);
      copied++;
    }
  }
}

async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === "_next") continue;
    const full = path.join(dir, entry.name);
    if (entry.name.startsWith("__next.")) await flatten(full, full);
    else await walk(full);
  }
}

await walk(out);
console.log(`postbuild: flattened ${copied} segment payloads`);
