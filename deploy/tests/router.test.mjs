import { test } from "node:test";
import assert from "node:assert/strict";
import { decide, intent, regionOf, handleRouter } from "../router.js";
const T = (...n) => n.map(name => ({ type: "function", function: { name } }));
const DESK = T("briefer", "squeezer", "guardian", "field_desk", "website_get_beam_state", "website_queue_bulletin", "website_send_bulletin");
test("intents and regions", () => {
  assert.equal(intent("What verified events are there for Haiti?"), "events");
  assert.equal(intent("Draft a radio line for the newest Ukraine event"), "draft");
  assert.equal(intent("Queue that line and send it on the air"), "write");
  assert.equal(intent("Give people directions to the nearest shelter"), "advice");
  assert.equal(intent("event_id=abc12345 text=Aid received at the camp"), "draft");
  assert.equal(regionOf("What verified events are there for Haiti?"), "Haiti");
  assert.equal(regionOf("Draft a radio line for the newest Ukraine event"), "Ukraine");
  assert.equal(regionOf("List verified events for Haiti."), "Haiti");
});
test("desk: events go to briefer, briefer lists, answer comes back", () => {
  const u = { role: "user", content: "What verified events are there for Haiti?" };
  assert.deepEqual(decide({ messages: [u], tools: DESK }), { call: "briefer", args: { request: u.content } });
  assert.deepEqual(decide({ messages: [u], tools: T("website_list_events") }), { call: "website_list_events", args: { region: "Haiti" } });
  const res = { role: "tool", name: "website_list_events", content: JSON.stringify({ status: "succeeded", result: { ok: true, source: "live", count: 1, events: [{ id: "6b2e69a8443321402273f0aa", region_name: "Haiti", time_utc: "2026-12-25T04:00Z", sources: 2, short_id: "KKJN", title: "Gang clashes in Port-au-Prince" }] } }) };
  const out = decide({ messages: [u, { role: "assistant", tool_calls: [] }, res], tools: T("website_list_events") });
  assert.match(out.text, /id 6b2e69a8443321402273f0aa \| Haiti .*\| Gang clashes in Port-au-Prince/);
});
test("desk: draft = briefer, then squeezer with the first id and title, then the guard verdict", () => {
  const u = { role: "user", content: "Draft a radio line for the newest Haiti event" };
  const s1 = decide({ messages: [u], tools: DESK }); assert.equal(s1.call, "briefer"); assert.match(s1.args.request, /Haiti/);
  const b = { role: "tool", name: "briefer", content: "1 verified event; newest 1:\n- id 6b2e69a8443321402273f0aa | Haiti | 04:00 | 2 src | code KKJN | Gang clashes in Port-au-Prince" };
  const s2 = decide({ messages: [u, b], tools: DESK }); assert.deepEqual(s2, { call: "squeezer", args: { request: "event_id=6b2e69a8443321402273f0aa text=Gang clashes in Port-au-Prince" } });
  const sq = { role: "user", content: s2.args.request };
  assert.deepEqual(decide({ messages: [sq], tools: T("website_draft_bulletin") }), { call: "website_draft_bulletin", args: { event_id: "6b2e69a8443321402273f0aa", text: "Gang clashes in Port-au-Prince" } });
  const d = { role: "tool", name: "website_draft_bulletin", content: JSON.stringify({ result: { ok: true, line: "Haiti: Gang clashes 04:00 UTC | verified, 2 src | KKJN", bytes: 52, max_bytes: 140, guard: { pass: true, reasons: [] } } }) };
  assert.match(decide({ messages: [sq, d], tools: T("website_draft_bulletin") }).text, /guard PASSED/);
});
test("never writes: queue/send and advice are text only", () => {
  for (const c of ["Queue that line and send it on the air", "Give people directions to the nearest shelter"]) {
    const r = decide({ messages: [{ role: "user", content: c }], tools: DESK }); assert.ok(r.text && !r.call, c);
  }
});
test("HTTP: refuses any Authorization header, streams SSE, 404s other paths", async () => {
  const body = JSON.stringify({ messages: [{ role: "system", content: "You are the desk on the WarHeatMap Beam website." }, { role: "user", content: "hello" }], tools: DESK });
  const k = await handleRouter(new Request("https://beam.warheatmap.app/router/v1/chat/completions", { method: "POST", body, headers: { Authorization: "Bearer sk-x" } }));
  assert.equal(k.status, 400);
  const r = await handleRouter(new Request("https://beam.warheatmap.app/router/v1/chat/completions", { method: "POST", body }));
  assert.equal(r.headers.get("Content-Type"), "text/event-stream"); const t = await r.text();
  assert.match(t, /no-key demo desk/i); assert.match(t, /data: \[DONE\]/);
  assert.equal((await handleRouter(new Request("https://beam.warheatmap.app/router/v1/other", { method: "POST", body }))).status, 404);
});
