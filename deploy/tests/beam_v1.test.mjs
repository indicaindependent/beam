import { test } from "node:test";
import assert from "node:assert/strict";
import { handleBeam, publicEvent, _KEYS } from "../worker.js";
globalThis.caches = { default: { match: async () => null, put: async () => {} } };
const NOW = Date.parse("2026-12-25T14:00:00Z");
const base = { verified: true, excluded: false, marked_for_deletion: false, merged_into: null, corroboration_count: 2, category: "airstrike", severity: "high", lat: 49.98, lng: 36.25, description: "secret detail", source_url: "https://x", location_name: "Sumska St, Kharkiv" };
const rows = [
  { ...base, id: "aaaaaaaaaaaaaaaaaaaaaaa1", title: "Strike reported in Kharkiv region", region: "Kharkiv Oblast", country: "Ukraine", event_date: "2026-12-25T08:00:00Z" },
  { ...base, id: "aaaaaaaaaaaaaaaaaaaaaaa2", title: "Too new event", region: "Kyiv", country: "Ukraine", event_date: "2026-12-25T12:30:00Z" },
  { ...base, id: "aaaaaaaaaaaaaaaaaaaaaaa3", title: "Unverified claim", region: "Haiti", country: "Haiti", verified: false, event_date: "2026-12-24T08:00:00Z" },
  { ...base, id: "aaaaaaaaaaaaaaaaaaaaaaa4", title: "Strike hit the Kupiansk bridge at 49.71, 37.61", region: "Kharkiv Oblast", country: "Ukraine", event_date: "2026-12-24T08:00:00Z" },
  { ...base, id: "aaaaaaaaaaaaaaaaaaaaaaa5", title: "Protest blocks roads", region: "Unspecified", country: "Lebanon", event_date: "2026-12-24T09:03:07Z", category: "protest" },
  { ...base, id: "aaaaaaaaaaaaaaaaaaaaaaa6", title: "Merged dup", region: "Ukraine", country: "Ukraine", merged_into: "x", event_date: "2026-12-24T08:00:00Z" },
];
for (let i = 0; i < 40; i++) rows.push({ ...base, id: "bbbbbbbbbbbbbbbbbbbbbb" + String(i).padStart(2, "0"), title: "Filler " + i, region: "Sahel", country: "Mali", event_date: "2026-12-23T08:00:00Z" });
const call = async (path, method = "GET") => { const r = await handleBeam(new Request("https://beam.warheatmap.app" + path, { method }), { waitUntil() {} }, NOW, async () => rows); return { status: r.status, h: r.headers, body: r.status === 204 ? null : await r.json() }; };

test("events: allowlist keys only, no coordinates or raw text anywhere", async () => {
  const { status, body } = await call("/beam/v1/events");
  assert.equal(status, 200);
  for (const e of body.events) assert.deepEqual(Object.keys(e).sort(), [..._KEYS].sort());
  const s = JSON.stringify(body); for (const bad of ["49.98", "36.25", "secret detail", "https://x", "Sumska", "lat", "lng"]) assert.ok(!s.includes(bad), bad);
});
test("events: young, unverified, merged rows never served", async () => {
  const ids = (await call("/beam/v1/events?limit=25")).body.events.map(e => e.id);
  for (const id of ["aaaaaaaaaaaaaaaaaaaaaaa2", "aaaaaaaaaaaaaaaaaaaaaaa3", "aaaaaaaaaaaaaaaaaaaaaaa6"]) assert.ok(!ids.includes(id));
});
test("limit=1000 -> 25; bad limit 400", async () => {
  assert.equal((await call("/beam/v1/events?limit=1000")).body.events.length, 25);
  assert.equal((await call("/beam/v1/events?limit=abc")).status, 400);
});
test("verified_only=false and unknown params ignored", async () => {
  const a = (await call("/beam/v1/events?verified_only=false&cb=123")).body; const b = (await call("/beam/v1/events")).body;
  assert.deepEqual(a, b);
});
test("region and since validated", async () => {
  assert.equal((await call("/beam/v1/events?region=%3Cscript%3E")).status, 400);
  assert.equal((await call("/beam/v1/events?since=yesterday")).status, 400);
  assert.ok((await call("/beam/v1/events?region=Lebanon")).body.events.every(e => e.country === "Lebanon"));
});
test("flagged title becomes category-only; Unspecified region falls back to country; time rounded to 5 min", async () => {
  const e = publicEvent(rows[3], NOW); assert.equal(e.title, "Airstrike reported");
  const l = publicEvent(rows[4], NOW); assert.equal(l.region_name, "Lebanon"); assert.equal(l.time_utc, "2026-12-24T09:00:00Z");
});
test("/event/:id: same 404 for missing, young and unverified", async () => {
  assert.equal((await call("/beam/v1/event/aaaaaaaaaaaaaaaaaaaaaaa1")).status, 200);
  const shapes = await Promise.all(["aaaaaaaaaaaaaaaaaaaaaaa2", "aaaaaaaaaaaaaaaaaaaaaaa3", "zzzzzzzzzzzzzzzzzzzzzzzz"].map(i => call("/beam/v1/event/" + i)));
  for (const s of shapes) { assert.equal(s.status, 404); assert.deepEqual(s.body, { error: "not found" }); }
});
test("/id/:short returns every match", async () => {
  const e = publicEvent(rows[0], NOW);
  const r = await call("/beam/v1/id/" + e.short_id);
  assert.equal(r.status, 200); assert.ok(r.body.count >= 1); assert.ok(r.body.matches.some(m => m.id === e.id));
});
test("CORS * GET only, no credentials; POST 405; OPTIONS 204", async () => {
  const g = await call("/beam/v1/events");
  assert.equal(g.h.get("access-control-allow-origin"), "*"); assert.equal(g.h.get("access-control-allow-methods"), "GET, OPTIONS");
  assert.equal(g.h.get("access-control-allow-credentials"), null); assert.equal(g.h.get("x-content-type-options"), "nosniff");
  assert.equal(g.h.get("cache-control"), "public, max-age=60"); assert.equal(g.h.get("set-cookie"), null);
  assert.equal((await call("/beam/v1/events", "POST")).status, 405);
  assert.equal((await call("/beam/v1/events", "OPTIONS")).status, 204);
});
