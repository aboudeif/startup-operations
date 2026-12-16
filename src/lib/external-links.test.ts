import { describe, expect, it, vi } from "vitest";

import { APP_CONFIG, EXTERNAL_LINKS } from "../config/app-config";
import {
  externalUrlFor,
  handleExternalLinkClick,
  isTauriRuntime,
  type ExternalLinkDeps,
} from "./external-links";

// Desktop webview origins (Windows / macOS+Linux respectively).
const DESKTOP_URL = "http://tauri.localhost/";
const WEB_URL = APP_CONFIG.liveUrl;

describe("externalUrlFor", () => {
  it("classifies the LinkedIn and feedback links as external on desktop", () => {
    expect(externalUrlFor(APP_CONFIG.linkedinUrl, DESKTOP_URL)).toBe(APP_CONFIG.linkedinUrl);
    expect(externalUrlFor(APP_CONFIG.feedbackUrl, DESKTOP_URL)).toBe(APP_CONFIG.feedbackUrl);
    expect(externalUrlFor(APP_CONFIG.repositoryUrl, DESKTOP_URL)).toBe(APP_CONFIG.repositoryUrl);
  });

  it("classifies cross-origin http(s) as external and same-origin as in-app", () => {
    expect(externalUrlFor("https://example.com/page", WEB_URL)).toBe("https://example.com/page");
    expect(externalUrlFor(`${WEB_URL}some/route`, WEB_URL)).toBeNull();
    expect(externalUrlFor("/", DESKTOP_URL)).toBeNull();
    expect(externalUrlFor("#main-content", DESKTOP_URL)).toBeNull();
  });

  it("hands mailto:/tel: to the OS but never script or blob/data URLs", () => {
    expect(externalUrlFor("mailto:someone@example.com", DESKTOP_URL)).toBe(
      "mailto:someone@example.com",
    );
    expect(externalUrlFor("tel:+201000000000", DESKTOP_URL)).toBe("tel:+201000000000");
    expect(externalUrlFor("javascript:alert(1)", DESKTOP_URL)).toBeNull();
    expect(externalUrlFor("blob:http://tauri.localhost/1234", DESKTOP_URL)).toBeNull();
    expect(externalUrlFor("data:text/plain,hi", DESKTOP_URL)).toBeNull();
    expect(externalUrlFor("file:///etc/passwd", DESKTOP_URL)).toBeNull();
    expect(externalUrlFor("http://[invalid", DESKTOP_URL)).toBeNull();
  });

  it("only allows the protocols granted in the opener capability scope", () => {
    expect(EXTERNAL_LINKS.protocols).toEqual(["https:", "http:", "mailto:", "tel:"]);
  });
});

function fakeClick(href: string, options: { download?: boolean; button?: number } = {}) {
  const anchor = {
    href,
    hasAttribute: (name: string) => name === "download" && Boolean(options.download),
  };
  const event = {
    button: options.button ?? 0,
    defaultPrevented: false,
    preventDefault: vi.fn(),
    target: { closest: () => anchor },
  };
  return event as unknown as Parameters<typeof handleExternalLinkClick>[0] & {
    preventDefault: ReturnType<typeof vi.fn>;
  };
}

function fakeDeps(
  openExternal = vi.fn<(url: string) => Promise<unknown>>().mockResolvedValue(undefined),
) {
  const deps: ExternalLinkDeps & {
    openExternal: typeof openExternal;
    fallbackOpen: ReturnType<typeof vi.fn<(url: string) => void>>;
  } = {
    openExternal,
    fallbackOpen: vi.fn<(url: string) => void>(),
    currentUrl: () => DESKTOP_URL,
  };
  return deps;
}

describe("handleExternalLinkClick", () => {
  it("opens external links through the opener and prevents webview navigation", () => {
    const deps = fakeDeps();
    const event = fakeClick(APP_CONFIG.linkedinUrl);
    expect(handleExternalLinkClick(event, deps)).toBe(true);
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(deps.openExternal).toHaveBeenCalledWith(APP_CONFIG.linkedinUrl);
    expect(deps.fallbackOpen).not.toHaveBeenCalled();
  });

  it("leaves in-app, download, and right-clicks to the webview", () => {
    const deps = fakeDeps();
    expect(handleExternalLinkClick(fakeClick(`${DESKTOP_URL}route`), deps)).toBe(false);
    expect(
      handleExternalLinkClick(fakeClick(APP_CONFIG.feedbackUrl, { download: true }), deps),
    ).toBe(false);
    expect(handleExternalLinkClick(fakeClick(APP_CONFIG.feedbackUrl, { button: 2 }), deps)).toBe(
      false,
    );
    expect(deps.openExternal).not.toHaveBeenCalled();
  });

  it("falls back to window.open when the opener rejects", async () => {
    const deps = fakeDeps(
      vi.fn<(url: string) => Promise<unknown>>().mockRejectedValue(new Error("denied")),
    );
    expect(handleExternalLinkClick(fakeClick(APP_CONFIG.feedbackUrl), deps)).toBe(true);
    await vi.waitFor(() => expect(deps.fallbackOpen).toHaveBeenCalledWith(APP_CONFIG.feedbackUrl));
  });
});

describe("isTauriRuntime", () => {
  it("detects the desktop shell and stays off on the web", () => {
    const desktop = { __TAURI_INTERNALS__: { invoke: vi.fn() } } as unknown as Window;
    const web = {} as Window;
    expect(isTauriRuntime(desktop)).toBe(true);
    expect(isTauriRuntime(web)).toBe(false);
  });
});
