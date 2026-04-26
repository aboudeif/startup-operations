import { Outlet, Link, createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";

import appCss from "../styles.css?url";

const appDescription =
  "A lightweight internal tool for mapping, monitoring, and improving startup value chains.";
const shareImageUrl =
  "https://storage.googleapis.com/gpt-engineer-file-uploads/INRF4pUTUyfKjhAROhrDPk3Z14u2/social-images/social-1777234145147-ChatGPT_Image_Apr_26,_2026,_11_08_34_PM.webp";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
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
      { title: "Value Chain Studio" },
      { name: "description", content: appDescription },
      { name: "author", content: "Lovable" },
      { property: "og:title", content: "Value Chain Studio" },
      { property: "og:description", content: appDescription },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:site", content: "@Lovable" },
      { name: "twitter:title", content: "Value Chain Studio" },
      { name: "twitter:description", content: appDescription },
      { property: "og:image", content: shareImageUrl },
      { name: "twitter:image", content: shareImageUrl },
      { name: "description", content: "دي tool لإدارة وتحليل الـ value chain بتاعة الشركة. بتخليك تبني كل الـ operations بتاعتك step-by-step، وتربط بينها كـ flow واضح." },
      { property: "og:description", content: "دي tool لإدارة وتحليل الـ value chain بتاعة الشركة. بتخليك تبني كل الـ operations بتاعتك step-by-step، وتربط بينها كـ flow واضح." },
      { name: "twitter:description", content: "دي tool لإدارة وتحليل الـ value chain بتاعة الشركة. بتخليك تبني كل الـ operations بتاعتك step-by-step، وتربط بينها كـ flow واضح." },
      { property: "og:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/INRF4pUTUyfKjhAROhrDPk3Z14u2/social-images/social-1777234145147-ChatGPT_Image_Apr_26,_2026,_11_08_34_PM.webp" },
      { name: "twitter:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/INRF4pUTUyfKjhAROhrDPk3Z14u2/social-images/social-1777234145147-ChatGPT_Image_Apr_26,_2026,_11_08_34_PM.webp" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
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
  return <Outlet />;
}
