// The build prerenders the single route in full to
// dist/client/index.html (B-26 — no masked SPA shell, which caused
// React hydration mismatch #418 on every load). Tauri bundles that
// file as the desktop entry; this step verifies it exists and really
// contains the prerendered planner, so a build-config regression
// fails here instead of shipping a shell that mismatches on load.
import { existsSync, readFileSync } from "node:fs";

const index = "dist/client/index.html";
if (!existsSync(index)) {
  console.error(`Missing ${index} — run the desktop build (npm run build:desktop).`);
  process.exit(1);
}
const html = readFileSync(index, "utf8");
if (!html.includes("main-content")) {
  console.error(
    `${index} does not contain the prerendered planner (masked shell regression, B-26).`,
  );
  process.exit(1);
}
console.log(`Desktop entry ready: ${index}`);
