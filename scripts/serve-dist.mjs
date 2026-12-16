#!/usr/bin/env node
/**
 * Minimal static server for the desktop SPA bundle (dist/client),
 * used by the Playwright E2E suite (playwright.config.ts). Serves
 * index.html as the SPA fallback so the exact bundle that ships in
 * the Tauri desktop app is what E2E exercises. No dependencies.
 */
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../dist/client", import.meta.url));
const port = Number(process.env.PORT ?? 4173);
const host = process.env.HOST ?? "127.0.0.1";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

const server = createServer((request, response) => {
  const urlPath = decodeURIComponent((request.url ?? "/").split("?")[0]);
  // Prevent path traversal outside dist/client.
  const candidate = normalize(join(root, urlPath));
  const filePath =
    candidate.startsWith(root) && existsSync(candidate) && statSync(candidate).isFile()
      ? candidate
      : join(root, "index.html");
  response.setHeader("content-type", MIME[extname(filePath)] ?? "application/octet-stream");
  response.setHeader("cache-control", "no-store");
  createReadStream(filePath).pipe(response);
});

server.listen(port, host, () => {
  console.log(`Serving dist/client at http://${host}:${port}/`);
});
