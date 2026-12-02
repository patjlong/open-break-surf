import { describe, expect, it } from "vitest";
import { createManifest } from "@/app/manifest";

describe("PWA manifest", () => {
  it("declares the installable Open Break app shell", () => {
    const manifest = createManifest();

    expect(manifest).toMatchObject({
      name: "Open Break Surf",
      short_name: "Open Break",
      start_url: "/app",
      display: "standalone",
      background_color: "#07131d",
      theme_color: "#07131d",
    });
    expect(manifest.icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ sizes: "192x192", type: "image/png" }),
        expect.objectContaining({ sizes: "512x512", type: "image/png" }),
        expect.objectContaining({
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable",
        }),
      ]),
    );
  });
});
