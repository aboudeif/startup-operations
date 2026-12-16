// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, cloudflare (build-only),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... } }) if needed.
//
// The app is a static single-route SPA in both deployments, with no
// server or backend. The one route ("/") is prerendered IN FULL to
// dist/client/index.html (B-26): TanStack Start's SPA-shell mode
// instead emitted a masked shell containing only the root match, so
// the client rendered the planner during hydration against an empty
// shell and React logged hydration mismatch #418 on every load.
// Prerendering the real route makes the static HTML match the
// client's deterministic first render (stored data loads in an
// effect after hydration); the web deployment rewrites to
// /index.html (vercel.json) and the desktop (Tauri) build bundles
// the same file offline (scripts/prepare-desktop.mjs verifies it).
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  cloudflare: false,
  tanstackStart: {
    prerender: { enabled: true },
    pages: [{ path: "/", prerender: { enabled: true } }],
  },
});
