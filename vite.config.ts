// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, cloudflare (build-only),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... } }) if needed.
//
// The app is a static SPA in both deployments: the web build emits
// dist/client/_shell.html (see vercel.json rewrites) and the desktop
// (Tauri) build (DESKTOP_BUILD=1, `npm run build:desktop`) bundles the
// same shell offline as dist/client/index.html via
// scripts/prepare-desktop.mjs. No server or backend is involved.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  cloudflare: false,
  tanstackStart: {
    spa: {
      enabled: true,
    },
  },
});
