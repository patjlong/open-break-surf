/** Renders public/brand/badge.svg to PNGs for review + icon assets. */
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

async function main() {
  const svg = readFileSync(path.resolve("public/brand/badge.svg"), "utf8");
  const browser = await chromium.launch();
  const bg = "#071521";
  // square icons: badge fills the frame; maskable keeps a 20% safe margin
  const squares = [
    { file: "public/brand/badge-render.png", px: 512, scale: 1 },
    { file: "public/icons/icon-192.png", px: 192, scale: 1 },
    { file: "public/icons/icon-512.png", px: 512, scale: 1 },
    { file: "public/icons/icon-maskable-512.png", px: 512, scale: 0.72 },
    { file: "public/icons/apple-touch-icon.png", px: 180, scale: 1 },
    { file: "src/app/icon.png", px: 64, scale: 1 },
  ];
  for (const s of squares) {
    const inner = Math.round(s.px * s.scale);
    const page = await browser.newPage({ viewport: { width: s.px, height: s.px } });
    await page.setContent(
      `<body style="margin:0;background:${bg};display:grid;place-items:center;width:${s.px}px;height:${s.px}px"><div style="width:${inner}px;height:${inner}px">${svg}</div></body>`,
    );
    await page.waitForTimeout(400);
    await page.screenshot({ path: s.file });
    await page.close();
  }
  // OG image: badge left, wordmark + tagline right
  const og = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await og.setContent(
    `<body style="margin:0;background:${bg};display:flex;align-items:center;gap:64px;padding:0 96px;width:1200px;height:630px;font-family:Arial,Helvetica,sans-serif">
       <div style="width:440px;height:440px;flex:none">${svg}</div>
       <div>
         <div style="color:#e8f1f4;font-size:64px;font-weight:700;letter-spacing:2px;line-height:1.1">Open Break Surf</div>
         <div style="color:#5eead4;font-size:34px;margin-top:20px;font-weight:600">Know before you go.</div>
         <div style="color:#a9bfc7;font-size:24px;margin-top:26px;line-height:1.5">Virginia Beach surf forecasting on open public data.<br/>Every number shows its source.</div>
       </div>
     </body>`,
  );
  await og.waitForTimeout(400);
  await og.screenshot({ path: "public/og/og-image.png" });
  await og.close();
  await browser.close();
  console.log("rendered all assets");
}
main();
