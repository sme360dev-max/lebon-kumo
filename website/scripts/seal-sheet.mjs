/**
 * The seal QA sheet:  node scripts/seal-sheet.mjs
 * Ten names (short, long, one word, accented, non-Latin) drawn with lib/seal.ts, in navy on paper and
 * in gold on navy, into qa/r13/seal-sheet.png. Look at every one: each must read as a finished seal.
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { sealSpec, sealSvg } from "../src/lib/seal.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NAMES = ["Rima Haddad", "Al Li", "Nadia", "Jean-Baptiste Emmanuel Zorg-Montgomery", "Zoë Müller", "Søren Ångström", "李 小龍", "Ольга Иванова", "Wael K.", "Bo"];
const CELL = 300;
const COLS = 5;

const cells = NAMES.map((name, i) => {
  const x = (i % COLS) * CELL;
  const y = Math.floor(i / COLS) * (CELL + 46) * 1;
  const spec = sealSpec(name);
  const inner = (color) => sealSvg(name, color).replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
  const label = `${name.replace(/&/g, "&amp;")}`;
  return `
  <g transform="translate(${x} ${y})">
    <rect width="${CELL}" height="${CELL}" fill="#f8f3e4"/>
    <g transform="translate(40 40) scale(${(CELL - 80) / 200})">${inner("#14273a")}</g>
    <text x="${CELL / 2}" y="${CELL + 20}" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" fill="#14273a">${label.slice(0, 34)}</text>
    <text x="${CELL / 2}" y="${CELL + 37}" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" fill="#40536a">${spec.rings} rings · ${spec.petal} · ${spec.rotation}°</text>
  </g>
  <g transform="translate(${x} ${y + 2 * (CELL + 46)})">
    <rect width="${CELL}" height="${CELL}" fill="#14273a"/>
    <g transform="translate(40 40) scale(${(CELL - 80) / 200})">${inner("#d3b468")}</g>
  </g>
  <g transform="translate(${x + 14} ${y + 14})"><rect width="44" height="44" rx="22" fill="#a9cce3"/><g transform="translate(3 3) scale(0.19)">${sealSvg(name, "#14273a", true).replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "")}</g></g>`;
});
const width = COLS * CELL;
const height = 4 * (CELL + 46);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#ffffff"/>${cells.join("")}</svg>`;
await mkdir(path.join(root, "qa", "r13"), { recursive: true });
const out = path.join(root, "qa", "r13", "seal-sheet.png");
await sharp(Buffer.from(svg)).png().toFile(out);
console.log(out);
