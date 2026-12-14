import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshStatusLine, SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { api, type ApiResponse } from "./api";

type Quake = ApiResponse<typeof api, "getEarthquakes">["events"][number];
type RegionFilter = "la";

const REGION_NAME = { la: "Los Angeles" } as const;
const DAY = 86400_000;

export function App() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["earthquakes"],
    queryFn: () => api.getEarthquakes({}),
    refetchInterval: 60_000,
  });
  const refresh = useMutation({
    mutationFn: () => api.refreshEarthquakes({}),
    onError: () => {},
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["earthquakes"] }),
  });

  // First ever open (nothing stored, never checked): fetch right away.
  const kicked = useRef(false);
  const needsFirstFetch =
    query.data !== undefined &&
    query.data.events.length === 0 &&
    query.data.status.asOf === null &&
    !query.data.status.running;
  useEffect(() => {
    if (needsFirstFetch && !kicked.current) {
      kicked.current = true;
      refresh.mutate();
    }
  }, [needsFirstFetch, refresh]);

  const [region] = useState<RegionFilter>("la");
  const [rangeDays, setRangeDays] = useState(90);
  const [minMag, setMinMag] = useState(0);
  const [sort, setSort] = useState<"newest" | "strongest">("newest");
  const [openId, setOpenId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const events = useMemo(() => query.data?.events ?? [], [query.data]);
  const now = query.data?.serverNowMs ?? Date.now();
  const latest = events[0];
  const fresh = events.filter((e) => e.isNew);

  const filtered = useMemo(() => {
    const cutoff = now - rangeDays * DAY;
    const list = events.filter(
      (e) =>
        e.region === region &&
        e.timeMs >= cutoff &&
        (e.mag ?? -1) >= minMag,
    );
    return sort === "strongest"
      ? [...list].sort((a, b) => (b.mag ?? -1) - (a.mag ?? -1) || b.timeMs - a.timeMs)
      : list;
  }, [events, region, rangeDays, minMag, sort, now]);

  const visible = showAll ? filtered : filtered.slice(0, 40);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto max-w-3xl px-4 pb-10">
        {/* status strip */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[var(--border)] py-3">
          <span className="font-mono text-xs tracking-wide text-[var(--dim)]">
            USGS · LOS ANGELES, CALIFORNIA · CHECKS EVERY 10 MIN
          </span>
          <span className="ml-auto flex items-center gap-3">
            <RefreshStatusLine
              status={query.data?.status}
              mutation={refresh}
              className="font-mono text-xs text-[var(--dim)]"
            />
            <button
              type="button"
              onClick={() => refresh.mutate()}
              disabled={refresh.isPending}
              className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm font-medium disabled:opacity-50"
            >
              {refresh.isPending ? "Checking…" : "Check now"}
            </button>
          </span>
        </div>

        {query.isPending && <p className="py-16 text-center text-[var(--dim)]">Loading earthquakes…</p>}
        {query.error && (
          <p className="py-16 text-center text-[var(--danger)]">
            Couldn't load stored earthquakes. {String(query.error)}
          </p>
        )}

        {query.data && events.length === 0 && (
          <div className="py-16 text-center">
            <p className="text-lg font-medium">
              {refresh.isPending || query.data.status.running
                ? "Fetching from USGS…"
                : "No earthquakes stored yet"}
            </p>
            <p className="mt-2 text-sm text-[var(--dim)]">
              {query.data.status.error ??
                "The first check pulls the last 365 days for the Los Angeles area."}
            </p>
          </div>
        )}

        {latest && (
          <>
            {fresh.length > 0 && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-[var(--danger)] bg-[var(--surface)] px-4 py-3"
              >
                <p className="font-semibold text-[var(--danger)]">
                  {fresh.length} new earthquake{fresh.length === 1 ? "" : "s"} reported in the
                  last 24 hours
                </p>
                <ul className="mt-1 text-sm">
                  {fresh.slice(0, 3).map((e) => (
                    <li key={e.id}>
                      M{fmtMag(e.mag)} — {e.place} · {age(e.timeMs, now)}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* hero: latest event */}
            <section aria-label="Latest earthquake" className="py-6">
              <p className="font-mono text-xs tracking-widest text-[var(--dim)]">
                LATEST · {REGION_NAME[latest.region].toUpperCase()} AREA{isNearby(latest) ? " · NEARBY" : ""}
                {latest.isNew && <span className="ml-2 font-bold text-[var(--danger)]">NEW</span>}
              </p>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-4">
                <span
                  className="font-mono text-7xl font-bold leading-none"
                  style={{ color: magColor(latest.mag) }}
                >
                  {latest.mag === null ? "—" : latest.mag.toFixed(1)}
                </span>
                <span className="font-mono text-lg text-[var(--dim)]">
                  magnitude{latest.magType ? ` (${latest.magType})` : ""}
                </span>
              </div>
              <h1 className="mt-2 text-2xl font-semibold leading-snug">{latest.place}</h1>
              <p className="mt-1 font-mono text-sm text-[var(--dim)]">
                {age(latest.timeMs, now)} · {fmtDateTime(latest.timeMs)}
                {latest.depthKm !== null && ` · ${latest.depthKm.toFixed(0)} km deep`}
                {latest.felt !== null && latest.felt > 0 && ` · felt by ${latest.felt} people`}
              </p>
              {(latest.tsunami || latest.alert) && (
                <p className="mt-2 font-semibold text-[var(--danger)]">
                  {latest.tsunami ? "Tsunami flag set by USGS. " : ""}
                  {latest.alert ? `PAGER alert: ${latest.alert}.` : ""}
                </p>
              )}
              <a
                href={latest.url}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-block py-1 text-sm font-medium text-[var(--accent)] underline"
              >
                USGS event page ↗
              </a>
            </section>

            {/* region strips */}
            <section aria-label="Region summary" className="grid gap-3 sm:grid-cols-2">
              {(["la"] as const).map((r) => (
                <RegionStrip
                  key={r}
                  region={r}
                  events={events.filter((e) => e.region === r)}
                  now={now}
                  active={region === r}
                  onSelect={() => {}}
                />
              ))}
            </section>

            <MonthlyBars events={events} region={region} now={now} />

            {/* filters */}
            <section aria-label="Filters" className="mt-6 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex gap-2" role="group" aria-label="Time range">
                  {[7, 30, 90, 365].map((d) => (
                    <Chip
                      key={d}
                      active={rangeDays === d}
                      onClick={() => {
                        setRangeDays(d);
                        setShowAll(false);
                      }}
                    >
                      {d === 365 ? "1 year" : `${d} days`}
                    </Chip>
                  ))}
                </div>
                <label className="ml-auto flex items-center gap-2 text-sm text-[var(--dim)]">
                  Min magnitude
                  <select
                    aria-label="Minimum magnitude"
                    value={minMag}
                    onChange={(e) => setMinMag(Number(e.target.value))}
                    className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                  >
                    <option value={0}>Any</option>
                    <option value={2}>M2+</option>
                    <option value={3}>M3+</option>
                    <option value={4}>M4+</option>
                    <option value={5}>M5+</option>
                  </select>
                </label>
                <label className="flex items-center gap-2 text-sm text-[var(--dim)]">
                  Sort
                  <select
                    aria-label="Sort order"
                    value={sort}
                    onChange={(e) => setSort(e.target.value as "newest" | "strongest")}
                    className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                  >
                    <option value="newest">Newest first</option>
                    <option value="strongest">Strongest first</option>
                  </select>
                </label>
              </div>
            </section>

            <p className="mt-5 font-mono text-xs text-[var(--dim)]">
              {filtered.length} EVENT{filtered.length === 1 ? "" : "S"} ·{" "}
              {REGION_NAME[region].toUpperCase()} · LAST{" "}
              {rangeDays === 365 ? "YEAR" : `${rangeDays} DAYS`}
              {minMag > 0 && ` · M${minMag}+`}
            </p>

            {filtered.length === 0 ? (
              <p className="border-t border-[var(--border)] py-10 text-center text-[var(--dim)]">
                No earthquakes in this window. Widen the time range to see older events.
              </p>
            ) : (
              <ul className="mt-1 divide-y divide-[var(--border)] border-y border-[var(--border)]">
                {visible.map((e) => (
                  <EventRow
                    key={e.id}
                    event={e}
                    now={now}
                    open={openId === e.id}
                    onToggle={() => setOpenId(openId === e.id ? null : e.id)}
                  />
                ))}
              </ul>
            )}
            {!showAll && filtered.length > visible.length && (
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="mt-3 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] py-2.5 text-sm font-medium"
              >
                Show all {filtered.length} events
              </button>
            )}

            <footer className="mt-8 space-y-1 text-xs leading-relaxed text-[var(--dim)]">
              <p>
                Source:{" "}
                <a
                  href="https://earthquake.usgs.gov/fdsnws/event/1/"
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                >
                  USGS Earthquake Catalog (FDSN Event API)
                </a>
                . Default city only: Los Angeles, California area
                33.3–34.9°N, 119.0–117.3°W — nearby offshore and coastal events are included, with the USGS
                place name shown as reported. No magnitude floor.
              </p>
              <p>
                This page updates every 10 minutes. New reports are flagged NEW for 24 hours;
                chat notifications for new events are sent separately.
              </p>
            </footer>
          </>
        )}
      </main>
    </div>
  );
}

function RegionStrip({
  region,
  events,
  now,
  active,
  onSelect,
}: {
  region: "la";
  events: Quake[];
  now: number;
  active: boolean;
  onSelect: () => void;
}) {
  const last = events[0];
  const count30 = events.filter((e) => e.timeMs >= now - 30 * DAY).length;
  const count7 = events.filter((e) => e.timeMs >= now - 7 * DAY).length;
  const strongest = events.reduce<Quake | undefined>(
    (best, e) => ((e.mag ?? -1) > (best?.mag ?? -1) ? e : best),
    undefined,
  );
  const color = "var(--la)";
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      aria-label={`Filter to ${REGION_NAME[region]}`}
      className="rounded-lg border bg-[var(--surface)] p-4 text-left"
      style={{ borderColor: active ? color : "var(--border)", borderWidth: active ? 2 : 1 }}
    >
      <span className="flex items-baseline justify-between">
        <span className="font-mono text-xs font-bold tracking-widest" style={{ color }}>
          {REGION_NAME[region].toUpperCase()} AREA
        </span>
        <span className="font-mono text-xs text-[var(--dim)]">
          {count7} in 7d · {count30} in 30d
        </span>
      </span>
      {last ? (
        <>
          <span className="mt-2 block text-base font-medium leading-snug">
            <span className="font-mono font-bold" style={{ color: magColor(last.mag) }}>
              M{fmtMag(last.mag)}
            </span>{" "}
            {last.place}
          </span>
          <span className="mt-1 block font-mono text-xs text-[var(--dim)]">
            last quake {age(last.timeMs, now)}
            {strongest && strongest.mag !== null &&
              ` · strongest this year M${strongest.mag.toFixed(1)}`}
          </span>
        </>
      ) : (
        <span className="mt-2 block text-sm text-[var(--dim)]">
          No earthquakes in the last year.
        </span>
      )}
    </button>
  );
}

function MonthlyBars({
  events,
  region,
  now,
}: {
  events: Quake[];
  region: RegionFilter;
  now: number;
}) {
  const months = useMemo(() => {
    const list: { label: string; la: number }[] = [];
    const base = new Date(now);
    for (let i = 11; i >= 0; i--) {
      const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
      const next = new Date(base.getFullYear(), base.getMonth() - i + 1, 1);
      const inMonth = events.filter((e) => e.timeMs >= d.getTime() && e.timeMs < next.getTime());
      list.push({
        label: d.toLocaleDateString(undefined, { month: "narrow" }),
        la: inMonth.filter((e) => e.region === "la").length,
      });
    }
    return list;
  }, [events, now]);
  const max = Math.max(
    1,
    ...months.map((m) => m.la),
  );
  return (
    <section aria-label="Earthquakes per month, last 12 months" className="mt-6">
      <p className="font-mono text-xs tracking-widest text-[var(--dim)]">
        EVENTS PER MONTH · LAST 12 MONTHS
      </p>
      <div className="mt-2 flex h-20 items-end gap-1.5 border-b border-[var(--border)]">
        {months.map((m, i) => {
          const laH = (m.la / max) * 100;
          const total = m.la;
          return (
            <div key={i} className="flex flex-1 flex-col items-center justify-end self-stretch">
              <span className="font-mono text-[10px] text-[var(--dim)]">{total || ""}</span>
              <div className="flex w-full max-w-8 flex-col justify-end" style={{ height: "70%" }}>
                {laH > 0 && (
                  <div style={{ height: `${laH}%`, background: "var(--la)", minHeight: 2 }} />
                )}
                {total === 0 && <div className="h-px w-full bg-[var(--border)]" />}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex gap-1.5">
        {months.map((m, i) => (
          <span key={i} className="flex-1 text-center font-mono text-[10px] text-[var(--dim)]">
            {m.label}
          </span>
        ))}
      </div>
    </section>
  );
}

function EventRow({
  event: e,
  now,
  open,
  onToggle,
}: {
  event: Quake;
  now: number;
  open: boolean;
  onToggle: () => void;
}) {
  const color = "var(--la)";
  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-label={`M${fmtMag(e.mag)} ${e.place}, ${age(e.timeMs, now)}. ${open ? "Hide" : "Show"} details`}
        className="flex w-full items-center gap-3 py-3 text-left"
      >
        <span
          className="w-14 shrink-0 rounded-md py-1.5 text-center font-mono text-lg font-bold"
          style={{ color: magColor(e.mag), border: `1px solid ${magColor(e.mag)}` }}
        >
          {fmtMag(e.mag)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium leading-snug">
            {e.place}
            {e.isNew && (
              <span className="ml-2 rounded bg-[var(--danger)] px-1.5 py-0.5 align-middle font-mono text-[10px] font-bold text-white">
                NEW
              </span>
            )}
            {isNearby(e) && (
              <span className="ml-2 rounded border border-[var(--border)] px-1.5 py-0.5 align-middle font-mono text-[10px] font-bold text-[var(--dim)]">
                NEARBY
              </span>
            )}
            {e.tsunami && (
              <span className="ml-2 font-mono text-[10px] font-bold text-[var(--danger)]">
                TSUNAMI FLAG
              </span>
            )}
          </span>
          <span className="block font-mono text-xs text-[var(--dim)]">
            <span style={{ color }}>L.A.</span> ·{" "}
            {age(e.timeMs, now)} · {fmtDateTime(e.timeMs)}
            {e.depthKm !== null && ` · ${e.depthKm.toFixed(0)} km deep`}
          </span>
        </span>
        <span aria-hidden className="text-[var(--dim)]">
          {open ? "▾" : "▸"}
        </span>
      </button>
      {open && (
        <div className="pb-4 pl-[4.25rem] pr-2 text-sm">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 font-mono text-xs sm:grid-cols-3">
            <Detail label="Magnitude" value={e.mag === null ? "—" : `${e.mag.toFixed(1)}${e.magType ? ` ${e.magType}` : ""}`} />
            <Detail label="Depth" value={e.depthKm === null ? "—" : `${e.depthKm.toFixed(1)} km`} />
            <Detail label="Coordinates" value={`${e.lat.toFixed(3)}°, ${e.lon.toFixed(3)}°`} />
            <Detail label="Your time" value={fmtDateTime(e.timeMs)} />
            <Detail
              label="Los Angeles time"
              value={fmtInZone(e.timeMs, "America/Los_Angeles")}
            />
            <Detail label="UTC" value={fmtInZone(e.timeMs, "UTC")} />
            <Detail label="Felt reports" value={e.felt === null ? "—" : String(e.felt)} />
            <Detail label="Intensity (CDI)" value={e.cdi === null ? "—" : e.cdi.toFixed(1)} />
            <Detail label="Intensity (MMI)" value={e.mmi === null ? "—" : e.mmi.toFixed(1)} />
            <Detail label="PAGER alert" value={e.alert ?? "none"} />
            <Detail label="Tsunami flag" value={e.tsunami ? "yes" : "no"} />
            <Detail label="Status" value={e.status ?? "—"} />
            <Detail label="Significance" value={e.sig === null ? "—" : String(e.sig)} />
            <Detail label="USGS updated" value={fmtDateTime(e.updatedMs)} />
            <Detail label="Event ID" value={e.id} />
          </dl>
          <a
            href={e.url}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-block py-1 font-medium text-[var(--accent)] underline"
          >
            Full report, map and felt reports on USGS ↗
          </a>
        </div>
      )}
    </li>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[var(--dim)]">{label}</dt>
      <dd className="text-[var(--text)]">{value}</dd>
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="rounded-full border px-3.5 py-1.5 text-sm font-medium"
      style={{
        borderColor: active ? "var(--accent)" : "var(--border)",
        background: active ? "var(--accent)" : "var(--surface)",
        color: active ? "var(--on-accent)" : "var(--text)",
      }}
    >
      {children}
    </button>
  );
}

// Inside the monitored rectangle but the USGS place name is outside the
// Los Angeles area itself (e.g. offshore or a nearby county).
function isNearby(e: Quake): boolean {
  return !e.place.includes("California");
}

function fmtMag(mag: number | null): string {
  return mag === null ? "—" : mag.toFixed(1);
}

function magColor(mag: number | null): string {
  if (mag === null) return "var(--dim)";
  if (mag >= 6) return "#ef4444";
  if (mag >= 5) return "#f97316";
  if (mag >= 4) return "#f59e0b";
  if (mag >= 2.5) return "#eab308";
  return "var(--la)";
}

function age(timeMs: number, now: number): string {
  const diff = Math.max(0, now - timeMs);
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  const months = Math.floor(days / 30.44);
  if (months < 12) return `${months} mo ago`;
  return `${(days / 365).toFixed(1)} yr ago`;
}

function fmtDateTime(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function fmtInZone(ms: number, timeZone: string): string {
  return new Date(ms).toLocaleString(undefined, {
    timeZone,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
}
