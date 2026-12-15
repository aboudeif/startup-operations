// TanStack Start SPA mode emits dist/client/_shell.html; Tauri expects an
// index.html entry in the bundled frontend directory.
import { copyFileSync, existsSync } from "node:fs";

const shell = "dist/client/_shell.html";
const index = "dist/client/index.html";
if (!existsSync(shell)) {
  console.error(`Missing ${shell} — run the desktop build (npm run build:desktop).`);
  process.exit(1);
}
copyFileSync(shell, index);
console.log(`Desktop entry ready: ${index}`);
