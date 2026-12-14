# earthquake-report 🫨

**Earthquakes for Los Angeles, California — built to work very good
with [Meta Muse](https://muse.ai).**

A friendly local report of USGS earthquakes in the Los Angeles area:
the latest quake big and clear, anything new in the last 24 hours
flagged, events per month for the last year, and a filterable list
(time range, minimum magnitude, newest or strongest) with expandable
details — depth, felt reports, tsunami flag, PAGER alert, and a link
to the official USGS event page.

Default city only: **L.A., California** (area 33.3–34.9°N,
119.0–117.3°W, so nearby offshore and coastal events that could be
felt in L.A. are included, labelled NEARBY, with the USGS place name
shown exactly as reported). No magnitude floor — even small ones
show. Data: the free
[USGS Earthquake Catalog](https://earthquake.usgs.gov/fdsnws/event/1/),
no API key, rolling last 365 days, checked every 10 minutes.

## Why Meta Muse?

This is a **Muse Space**: deploy it in the Muse app and it lives
next to your chats, with a home-screen widget for the latest quake.
Muse refreshes it, can notify you about new events, and answers in
plain English — *"any quakes near L.A. this week?"* — while the
history stays in your Space.

Want a different city? Change the one rectangle in
`server/src/actions.ts` (`REGIONS`) and the labels — that is the
whole customization.

## Deploy it

This GitHub repo is the source, not a running website:

1. Open the **Muse app** and start a chat.
2. Ask Muse to build an Earthquake Space from this repo — or
   describe it: *"USGS earthquakes for Los Angeles, checked every
   10 minutes, notify me about new ones, no magnitude floor."*
3. Muse builds it, schedules the refresh, and keeps it current.

The source here is the reference implementation (React client in
`client/`, server actions in `server/`, schema/migrations in
`drizzle/`). It uses Muse's Space runtime, so the practical way to
run it is inside Muse.

For safety decisions, always check official USGS / local alerts —
this report is information, not an early-warning system.

## License

MIT — see [LICENSE](LICENSE).
