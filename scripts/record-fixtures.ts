/**
 * Records REAL responses from every upstream data source into tests/fixtures/.
 * Run: npm run fixtures
 * Fixtures are the contract-test ground truth - never hand-edit them.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const FIXTURES = path.join(process.cwd(), "tests", "fixtures");
const NWS_UA = process.env.NWS_USER_AGENT ?? "openbreaksurf.example (contact@example.com)";

// 4 VB spots, order matches seed.sql sort_order
const LATS = "36.829,36.8258,36.818,36.727";
const LONS = "-75.9663,-75.9667,-75.965,-75.925";

const MARINE_VARS = [
  "wave_height",
  "wave_direction",
  "wave_period",
  "swell_wave_height",
  "swell_wave_direction",
  "swell_wave_period",
  "swell_wave_peak_period",
  "secondary_swell_wave_height",
  "secondary_swell_wave_direction",
  "secondary_swell_wave_period",
  "wind_wave_height",
  "wind_wave_direction",
  "wind_wave_period",
  "sea_surface_temperature",
].join(",");

const WEATHER_HOURLY = [
  "wind_speed_10m",
  "wind_direction_10m",
  "wind_gusts_10m",
  "temperature_2m",
  "weather_code",
  "precipitation",
].join(",");

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10).replaceAll("-", "");
}

type Target = {
  name: string;
  url: string;
  ext: "json" | "txt";
  headers?: Record<string, string>;
};

const targets: Target[] = [
  {
    name: "open-meteo-marine",
    url: `https://marine-api.open-meteo.com/v1/marine?latitude=${LATS}&longitude=${LONS}&hourly=${MARINE_VARS}&forecast_days=16&timezone=UTC`,
    ext: "json",
  },
  {
    name: "open-meteo-weather",
    url: `https://api.open-meteo.com/v1/forecast?latitude=${LATS}&longitude=${LONS}&hourly=${WEATHER_HOURLY}&daily=sunrise,sunset&forecast_days=16&timezone=UTC`,
    ext: "json",
  },
  {
    name: "ndbc-44014-txt",
    url: "https://www.ndbc.noaa.gov/data/realtime2/44014.txt",
    ext: "txt",
  },
  {
    name: "ndbc-44014-spec",
    url: "https://www.ndbc.noaa.gov/data/realtime2/44014.spec",
    ext: "txt",
  },
  {
    // 8638863 (Chesapeake Bay Bridge Tunnel) is predictions-capable; obs sensors live at 8638610.
    name: "coops-8638863-predictions",
    url: `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions&station=8638863&datum=MLLW&units=english&time_zone=gmt&interval=hilo&format=json&begin_date=${todayYmd()}&range=336`,
    ext: "json",
  },
  {
    // 6-minute predicted curve for the tide chart (not just hi/lo)
    name: "coops-8638863-predictions-curve",
    url: `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions&station=8638863&datum=MLLW&units=english&time_zone=gmt&format=json&begin_date=${todayYmd()}&range=48`,
    ext: "json",
  },
  {
    name: "coops-8638610-water-temp",
    url: "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=water_temperature&station=8638610&units=english&time_zone=gmt&format=json&date=latest",
    ext: "json",
  },
  {
    name: "coops-8638610-water-level",
    url: "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=water_level&station=8638610&datum=MLLW&units=english&time_zone=gmt&format=json&date=latest",
    ext: "json",
  },
  {
    name: "nws-alerts-vaz098",
    url: "https://api.weather.gov/alerts/active?zone=VAZ098",
    ext: "json",
    headers: { "User-Agent": NWS_UA, Accept: "application/geo+json" },
  },
  {
    name: "nws-alerts-anz656",
    url: "https://api.weather.gov/alerts/active?zone=ANZ656",
    ext: "json",
    headers: { "User-Agent": NWS_UA, Accept: "application/geo+json" },
  },
  {
    name: "nws-srf-akq-list",
    url: "https://api.weather.gov/products/types/SRF/locations/AKQ",
    ext: "json",
    headers: { "User-Agent": NWS_UA },
  },
];

async function record(t: Target): Promise<string> {
  const res = await fetch(t.url, { headers: t.headers });
  if (!res.ok) throw new Error(`${t.name}: HTTP ${res.status}`);
  const body = await res.text();
  const file = path.join(FIXTURES, `${t.name}.${t.ext}`);
  await writeFile(file, body, "utf8");
  return `${t.name}.${t.ext} (${body.length} bytes)`;
}

async function main() {
  await mkdir(FIXTURES, { recursive: true });
  const results: string[] = [];

  for (const t of targets) {
    try {
      results.push(`OK   ${await record(t)}`);
    } catch (err) {
      results.push(`FAIL ${t.name}: ${(err as Error).message}`);
    }
  }

  // SRF product text: follow the latest product id from the list fixture
  try {
    const srfList = targets.find((t) => t.name === "nws-srf-akq-list")!;
    const listRes = await fetch(srfList.url, { headers: { "User-Agent": NWS_UA } });
    const list = (await listRes.json()) as { "@graph"?: Array<{ "@id": string }> };
    const latest = list["@graph"]?.[0]?.["@id"];
    if (latest) {
      const prodRes = await fetch(latest, { headers: { "User-Agent": NWS_UA } });
      const prod = await prodRes.text();
      await writeFile(path.join(FIXTURES, "nws-srf-akq-latest.json"), prod, "utf8");
      results.push(`OK   nws-srf-akq-latest.json (${prod.length} bytes)`);
    } else {
      results.push("WARN nws-srf-akq-latest: no products in list");
    }
  } catch (err) {
    results.push(`FAIL nws-srf-akq-latest: ${(err as Error).message}`);
  }

  console.log(results.join("\n"));
  if (results.some((r) => r.startsWith("FAIL"))) process.exitCode = 1;
}

main();
