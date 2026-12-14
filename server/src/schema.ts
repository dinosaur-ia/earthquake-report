import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const events = sqliteTable(
  "events",
  {
    id: text("id").primaryKey(),
    region: text("region", { enum: ["la"] }).notNull(),
    mag: real("mag"),
    place: text("place").notNull(),
    title: text("title").notNull(),
    timeMs: integer("time_ms").notNull(),
    updatedMs: integer("updated_ms").notNull(),
    url: text("url").notNull(),
    felt: integer("felt"),
    cdi: real("cdi"),
    mmi: real("mmi"),
    alert: text("alert"),
    status: text("status"),
    tsunami: integer("tsunami").notNull().default(0),
    sig: integer("sig"),
    magType: text("mag_type"),
    eventType: text("event_type"),
    lon: real("lon").notNull(),
    lat: real("lat").notNull(),
    depthKm: real("depth_km"),
    firstSeenMs: integer("first_seen_ms").notNull(),
  },
  (t) => [index("events_region_time_idx").on(t.region, t.timeMs)],
);
