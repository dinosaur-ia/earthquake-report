import {
defineAction,
refreshData,
refreshStatus,
refreshStatusSchema,
z,
type ActionsModule,
type Ctx,
} from "@hatch/space-sdk";
import { desc, lt } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";

const REFRESH_KEY = "usgs-earthquakes";
const WINDOW_DAYS = 365;

// Default city only: Los Angeles, California area. The rectangle
// includes nearby offshore/coastal events that could be felt in L.A.,
// with no magnitude floor. Change this one rectangle to your city.
const REGIONS = [
  { key: "la" as const, minLat: 33.3, maxLat: 34.9, minLon: -119.0, maxLon: -117.3 },
];

const eventSchema = z.object({
  id: z.string(),
  region: z.enum(["la"]),
  mag: z.number().nullable(),
  place: z.string(),
  title: z.string(),
  timeMs: z.number(),
  updatedMs: z.number(),
  url: z.string(),
  felt: z.number().nullable(),
  cdi: z.number().nullable(),
  mmi: z.number().nullable(),
  alert: z.string().nullable(),
  status: z.string().nullable(),
  tsunami: z.boolean(),
  sig: z.number().nullable(),
  magType: z.string().nullable(),
  eventType: z.string().nullable(),
  lon: z.number(),
  lat: z.number(),
  depthKm: z.number().nullable(),
  isNew: z.boolean(),
});

type QuakeEvent = z.infer<typeof eventSchema>;

export const Actions = {
  getEarthquakes: defineAction({
    description:
      "Lists stored USGS earthquakes for the Los Angeles, California area from the last 365 days, newest first, with refresh status.",
    request: z.object({}),
    response: z.object({
      events: z.array(eventSchema),
      status: refreshStatusSchema,
      serverNowMs: z.number(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.events)
        .orderBy(desc(schema.events.timeMs));
      const now = Date.now();
      return {
        events: rows.map((r): QuakeEvent => ({
          id: r.id,
          region: r.region,
          mag: r.mag,
          place: r.place,
          title: r.title,
          timeMs: r.timeMs,
          updatedMs: r.updatedMs,
          url: r.url,
          felt: r.felt,
          cdi: r.cdi,
          mmi: r.mmi,
          alert: r.alert,
          status: r.status,
          tsunami: r.tsunami === 1,
          sig: r.sig,
          magType: r.magType,
          eventType: r.eventType,
          lon: r.lon,
          lat: r.lat,
          depthKm: r.depthKm,
          // First seen in the last 24h, and not part of the initial seed
          // (seeded rows carry first_seen = event time).
          isNew: now - r.firstSeenMs < 24 * 3600_000 && r.firstSeenMs > r.timeMs + 3600_000,
        })),
        status: await refreshStatus(ctx, REFRESH_KEY),
        serverNowMs: now,
      };
    },
  }),

  refreshEarthquakes: defineAction({
    description:
      "Fetches the last 365 days of USGS earthquakes for the Los Angeles, California area and updates the stored list. Runs every 10 minutes on schedule.",
    request: z.object({}),
    response: z.object({
      status: refreshStatusSchema,
      laCount: z.number(),
      newCount: z.number(),
    }),
    async handler(ctx) {
      let counts = { la: 0, fresh: 0 };
      const status = await refreshData(ctx, REFRESH_KEY, {
        label: "earthquakes",
        isEmpty: () => false,
        fetch: (signal) => fetchAllRegions(signal),
        save: async (fetched) => {
          counts = await saveEvents(ctx, fetched);
        },
      });
      ctx.invalidateQueries();
      return { status, laCount: counts.la, newCount: counts.fresh };
    },
  }),
} satisfies ActionsModule;

interface FetchedEvent {
  id: string;
  region: "la";
  mag: number | null;
  place: string;
  title: string;
  timeMs: number;
  updatedMs: number;
  url: string;
  felt: number | null;
  cdi: number | null;
  mmi: number | null;
  alert: string | null;
  status: string | null;
  tsunami: number;
  sig: number | null;
  magType: string | null;
  eventType: string | null;
  lon: number;
  lat: number;
  depthKm: number | null;
}

async function fetchAllRegions(signal: AbortSignal): Promise<FetchedEvent[]> {
  const start = new Date(Date.now() - WINDOW_DAYS * 86400_000).toISOString();
  const all: FetchedEvent[] = [];
  for (const region of REGIONS) {
    const params = new URLSearchParams({
      format: "geojson",
      starttime: start,
      minlatitude: String(region.minLat),
      maxlatitude: String(region.maxLat),
      minlongitude: String(region.minLon),
      maxlongitude: String(region.maxLon),
      orderby: "time",
    });
    const res = await fetch(
      `https://earthquake.usgs.gov/fdsnws/event/1/query?${params.toString()}`,
      { signal, headers: { accept: "application/geo+json" } },
    );
    if (!res.ok) throw new Error(`USGS returned ${res.status} for ${region.key}`);
    const data = (await res.json()) as {
      features?: Array<{
        id?: string;
        properties?: Record<string, unknown>;
        geometry?: { coordinates?: unknown[] };
      }>;
    };
    for (const f of data.features ?? []) {
      const p = f.properties ?? {};
      const coords = f.geometry?.coordinates ?? [];
      const lon = num(coords[0]);
      const lat = num(coords[1]);
      const timeMs = num(p.time);
      if (!f.id || lon === null || lat === null || timeMs === null) continue;
      all.push({
        id: f.id,
        region: region.key,
        mag: num(p.mag),
        place: str(p.place) ?? "Unknown location",
        title: str(p.title) ?? str(p.place) ?? "Earthquake",
        timeMs,
        updatedMs: num(p.updated) ?? timeMs,
        url: str(p.url) ?? `https://earthquake.usgs.gov/earthquakes/eventpage/${f.id}`,
        felt: num(p.felt),
        cdi: num(p.cdi),
        mmi: num(p.mmi),
        alert: str(p.alert),
        status: str(p.status),
        tsunami: num(p.tsunami) === 1 ? 1 : 0,
        sig: num(p.sig),
        magType: str(p.magType),
        eventType: str(p.type),
        lon,
        lat,
        depthKm: num(coords[2]),
      });
    }
  }
  return all;
}

async function saveEvents(
  ctx: Ctx,
  fetched: FetchedEvent[],
): Promise<{ la: number; fresh: number }> {
  const db = ctx.db<typeof schema>();
  const existing = await db
    .select({ id: schema.events.id, firstSeenMs: schema.events.firstSeenMs })
    .from(schema.events);
  const firstSeen = new Map(existing.map((r) => [r.id, r.firstSeenMs]));
  const initialLoad = existing.length === 0;
  const now = Date.now();
  const cutoff = now - WINDOW_DAYS * 86400_000;

  let fresh = 0;
  const statements: BatchItem<"sqlite">[] = [
    db.delete(schema.events).where(lt(schema.events.timeMs, cutoff)),
  ];
  for (const e of fetched) {
    const seen = firstSeen.get(e.id);
    if (seen === undefined && !initialLoad) fresh += 1;
    const row = {
      ...e,
      // Seed rows are not "new"; genuinely new reports stamp now.
      firstSeenMs: seen ?? (initialLoad ? e.timeMs : now),
    };
    statements.push(
      db
        .insert(schema.events)
        .values(row)
        .onConflictDoUpdate({ target: schema.events.id, set: row }),
    );
  }
  const [first, ...rest] = statements;
  if (first) await db.batch([first, ...rest]);

  return {
    la: fetched.filter((e) => e.region === "la").length,
    fresh,
  };
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
function str(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}
