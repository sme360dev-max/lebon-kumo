/**
 * `npm run build:demo`: the static export as the browser-only demo (no backend), whatever
 * .env.local says. The e2e tests run against this build (npm run gate).
 */
import { spawnSync } from "node:child_process";

const run = (command) => {
  const result = spawnSync(command, { stdio: "inherit", shell: true, env: { ...process.env, NEXT_PUBLIC_DEMO: "1" } });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

run("npx next build");
run("node scripts/postbuild.mjs");
