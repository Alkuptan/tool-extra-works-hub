import type { MetadataRoute } from "next";

/**
 * Lets a phone add the tool to its home screen and open it full screen, like
 * an app (plan 081). Nothing works offline: it is the same site.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Extra Works Hub",
    short_name: "Extra Works",
    description: "Register of El Gouna extra-works cases",
    start_url: "/cases",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/app-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/app-icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/app-icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
