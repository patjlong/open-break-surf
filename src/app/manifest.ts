import type { MetadataRoute } from "next";

export function createManifest(): MetadataRoute.Manifest {
  return {
    name: "Open Break Surf",
    short_name: "Open Break",
    description: "Virginia Beach surf forecasts and session logging.",
    start_url: "/app",
    display: "standalone",
    background_color: "#07131d",
    theme_color: "#07131d",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

export default createManifest;
