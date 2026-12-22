import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BerekeBox", short_name: "BerekeBox", description: "Сюрприз-боксы со скидкой от 50%", id: "/", start_url: "/", display: "standalone",
    background_color: "#14693f", theme_color: "#14693f",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
