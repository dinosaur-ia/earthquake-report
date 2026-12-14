import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { widgetId } from "./spaceTarget";
import { Glance, WidgetFrame } from "./widget-kit";

export function Widget() {
  const query = useQuery({
    queryKey: ["earthquakes"],
    queryFn: () => api.getEarthquakes({}),
  });
  const events = query.data?.events ?? [];
  const now = query.data?.serverNowMs ?? Date.now();
  const latest = events[0];
  const la = events.find((e) => e.region === "la");
  const fresh = events.filter((e) => e.isNew).length;

  const rows = [
    {
      id: "la",
      title: "Los Angeles",
      detail: la ? `M${la.mag?.toFixed(1) ?? "—"} · ${age(la.timeMs, now).replace(" ago","")}` : "none",
    },
    ...events.slice(1, 4).map((e) => ({
      id: e.id,
      title: `${nearby(e) ? "Near " : ""}L.A. · ${shortPlace(e.place)}`,
      detail: `M${e.mag?.toFixed(1) ?? "—"}`,
    })),
  ];

  return (
    <WidgetFrame>
      <div data-widget={widgetId ?? "default"} style={{ display: "contents" }}>
        {query.isPending ? (
          <Glance label="Earthquakes" value="–" caption="Loading…" />
        ) : latest ? (
          <Glance
            label="Latest quake"
            value={latest.mag === null ? "—" : `M${latest.mag.toFixed(1)}`}
            tone={
              (latest.mag ?? 0) >= 5 ? "alert" : (latest.mag ?? 0) >= 4 ? "warn" : undefined
            }
            level={fresh > 0 ? `${fresh} new` : undefined}
            caption={`${shortPlace(latest.place)} · ${age(latest.timeMs, now).replace(" ago","")}`}
            rows={rows}
            note="USGS, checked every 10 minutes."
          />
        ) : (
          <Glance
            label="Earthquakes"
            value="–"
            caption="No events stored yet — open to check USGS."
          />
        )}
      </div>
    </WidgetFrame>
  );
}

function nearby(e: { region: string; place: string }): boolean {
  return !e.place.includes("California");
}

function shortPlace(place: string): string {
  const afterOf = place.split(" of ").slice(1).join(" of ") || place;
  return afterOf.replace(/, California$/, "");
}

function age(timeMs: number, now: number): string {
  const mins = Math.floor(Math.max(0, now - timeMs) / 60_000);
  if (mins < 60) return `${Math.max(mins, 1)}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30.44)}mo ago`;
}
