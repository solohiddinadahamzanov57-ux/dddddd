export const dynamic = "force-static";

/** A route, not `manifest.ts`: the layout links it with credentials, so it also loads while the site is behind a login. */
export const GET = () =>
  Response.json({
    name: "BerekeBox", short_name: "BerekeBox", description: "Сюрприз-боксы со скидкой от 50%", id: "/", start_url: "/", display: "standalone", lang: "ru", categories: ["food", "shopping"],
    background_color: "#14693f", theme_color: "#14693f",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Мои боксы", url: "/orders", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Кабинет заведения", url: "/partner/app", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
  }, { headers: { "Content-Type": "application/manifest+json" } });
