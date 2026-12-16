import { EXTERNAL_LINKS } from "../config/app-config";

/**
 * External-link handling for the Tauri desktop shell.
 *
 * A plain `<a target="_blank">` is dead inside the desktop webview:
 * there is no browser tab to open and, without the opener plugin,
 * nothing hands the URL to the operating system. On desktop we
 * therefore intercept clicks on external anchors and route them
 * through tauri-plugin-opener (`plugin:opener|open_url`, granted in
 * src-tauri/capabilities/default.json), which opens the URL in the
 * user's default browser. (The plugin also injects its own
 * target="_blank" interceptor; ours runs first on `document` and
 * preventDefaults, so the plugin's window-level handler sees
 * `defaultPrevented` and does not open the URL a second time. Ours
 * additionally covers external anchors without target="_blank" and
 * middle-clicks.) On the web no handler is installed, so
 * browser behaviour (new tab, modifier clicks, context menu) is
 * completely unchanged.
 */

type TauriInternals = {
  invoke: (command: string, args?: Record<string, unknown>) => Promise<unknown>;
};

type TauriWindow = Window & { __TAURI_INTERNALS__?: TauriInternals };

/** True when running inside the Tauri desktop shell, false on the web. */
export function isTauriRuntime(win: Window = window): boolean {
  return typeof (win as TauriWindow).__TAURI_INTERNALS__?.invoke === "function";
}

/**
 * Classify an anchor href: returns the absolute URL string when it
 * points outside the app and must be handed to the OS, or null when
 * the webview/browser should handle it itself (in-app routes, hash
 * links, downloads, and non-navigable schemes such as blob:/data:
 * used by the export actions).
 */
export function externalUrlFor(href: string, currentUrl: string): string | null {
  let url: URL;
  let current: URL;
  try {
    current = new URL(currentUrl);
    url = new URL(href, current);
  } catch {
    return null;
  }
  if (!(EXTERNAL_LINKS.protocols as readonly string[]).includes(url.protocol)) {
    return null;
  }
  // http(s) links back into the app itself stay in-app; mailto:/tel:
  // have no origin and always belong to an external handler.
  if ((url.protocol === "http:" || url.protocol === "https:") && url.origin === current.origin) {
    return null;
  }
  return url.href;
}

export type ExternalLinkDeps = {
  /** Opens a URL outside the app; injectable for tests. */
  openExternal: (url: string) => Promise<unknown>;
  /** Fallback when the opener fails; injectable for tests. */
  fallbackOpen: (url: string) => void;
  currentUrl: () => string;
};

function defaultDeps(win: Window): ExternalLinkDeps {
  return {
    openExternal: (url) => {
      const internals = (win as TauriWindow).__TAURI_INTERNALS__;
      if (!internals) return Promise.reject(new Error("Tauri opener unavailable"));
      // Same command + argument shape @tauri-apps/plugin-opener uses;
      // invoked directly so the web bundle needs no Tauri JS dependency.
      return internals.invoke(EXTERNAL_LINKS.openerCommand, { url, with: null });
    },
    fallbackOpen: (url) => {
      win.open(url, "_blank", "noreferrer");
    },
    currentUrl: () => win.location.href,
  };
}

/**
 * Click handler core, separated from DOM wiring so it is unit-testable.
 * Returns true when the click was taken over (external link on desktop).
 */
export function handleExternalLinkClick(
  event: Pick<MouseEvent, "button" | "defaultPrevented" | "preventDefault" | "target">,
  deps: ExternalLinkDeps,
): boolean {
  if (event.defaultPrevented || event.button > 1) return false;
  const target = event.target as Element | null;
  const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!anchor || anchor.hasAttribute("download")) return false;
  const url = externalUrlFor(anchor.href, deps.currentUrl());
  if (!url) return false;
  event.preventDefault();
  void deps.openExternal(url).catch(() => deps.fallbackOpen(url));
  return true;
}

/**
 * Install the desktop external-link interceptor. No-op on the web.
 * Returns a cleanup function that removes the listeners.
 */
export function installExternalLinkHandler(win: Window = window): () => void {
  if (!isTauriRuntime(win)) return () => {};
  const deps = defaultDeps(win);
  const onClick = (event: MouseEvent) => {
    handleExternalLinkClick(event, deps);
  };
  // Middle-click fires auxclick, not click, in the webview.
  win.document.addEventListener("click", onClick);
  win.document.addEventListener("auxclick", onClick);
  return () => {
    win.document.removeEventListener("click", onClick);
    win.document.removeEventListener("auxclick", onClick);
  };
}
