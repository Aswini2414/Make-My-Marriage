// Runs before `next build`: the theme artwork size budget (tests/site/art-budget.test.tsx).
// Vitest is a dev dependency, so a production-only install (npm ci --omit=dev) skips the check;
// CI runs it as part of `npm test`.
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";

if (!existsSync("node_modules/vitest")) {
  console.log("art-budget: vitest is not installed, skipping (npm test runs this check).");
  process.exit(0);
}
const run = spawnSync("npx", ["vitest", "run", "tests/site/art-budget.test.tsx"], {
  stdio: "inherit",
  shell: true,
});
process.exit(run.status ?? 1);
