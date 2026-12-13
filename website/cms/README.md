# Website content

The café edits the website in the Django admin (**Website content**), not here. `fields.json` lists what
can be edited: each page's fields (`<file>.<path in src/data>`) and photo slots.

1. Saved changes live in the backend (`backend/content`), only where they differ from `src/data/*.json`.
2. `scripts/pull-content.mjs` runs before `next build` and `next dev`: it fetches `/api/content/`, prepares
   the photos into `public/cms/` and writes `.cms/content.json` (neither is committed).
3. `src/lib/cms.ts` lays them over the JSON, then the zod checks in `src/lib/content.ts` run as always.

To make another line editable, add it to `fields.json` and run `npm run content:schema`, which writes
`backend/content/data/schema.json`. Run it too after changing the default copy of a listed field.
