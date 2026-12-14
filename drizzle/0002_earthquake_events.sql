DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE events (
  id TEXT PRIMARY KEY,
  region TEXT NOT NULL,
  mag REAL,
  place TEXT NOT NULL,
  title TEXT NOT NULL,
  time_ms INTEGER NOT NULL,
  updated_ms INTEGER NOT NULL,
  url TEXT NOT NULL,
  felt INTEGER,
  cdi REAL,
  mmi REAL,
  alert TEXT,
  status TEXT,
  tsunami INTEGER NOT NULL DEFAULT 0,
  sig INTEGER,
  mag_type TEXT,
  event_type TEXT,
  lon REAL NOT NULL,
  lat REAL NOT NULL,
  depth_km REAL,
  first_seen_ms INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX events_region_time_idx ON events (region, time_ms DESC);
