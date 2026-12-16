import { useEffect } from "react";
import { Outlet, Link, createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";

import { APP_CONFIG } from "../config/app-config";
import { STRINGS } from "../config/i18n-en";
import { installExternalLinkHandler } from "../lib/external-links";
import appCss from "../styles.css?url";

const appDescription = APP_CONFIG.description;

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">{STRINGS.notFound.code}</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">{STRINGS.notFound.title}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{STRINGS.notFound.description}</p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {STRINGS.notFound.goHome}
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: APP_CONFIG.name },
      { name: "description", content: appDescription },
      { name: "author", content: APP_CONFIG.author },
      { property: "og:title", content: APP_CONFIG.name },
      { property: "og:description", content: appDescription },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: APP_CONFIG.name },
      { name: "twitter:description", content: appDescription },
      { property: "og:url", content: APP_CONFIG.liveUrl },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.ico" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  // Desktop only: route external anchors (LinkedIn, feedback form) to
  // the default browser via tauri-plugin-opener. No-op on the web.
  useEffect(() => installExternalLinkHandler(), []);
  return <Outlet />;
}
