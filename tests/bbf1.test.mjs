import { test } from "node:test";
import assert from "node:assert/strict";
import { pack, guard, byteLen, shortId, packPeer, parseTail, MAX_BYTES } from "../js/bbf1.js";

const now = new Date("2026-12-25T12:00:00Z");
const ev = { id: "evt_123", region_name: "Kharkiv Oblast", verified: true, sources: 3, time_utc: "2026-12-25T06:17:00Z" };
const ctx = { fetchedIds: new Set(["evt_123"]), now };

test("golden: human words first, tail last, within budget", () => {
  const r = pack(ev, "Drone attack reported, power cuts across the oblast.");
  assert.equal(r.ok, true);
  assert.equal(r.line, "Kharkiv Oblast: Drone attack reported, power cuts across the oblast. 06:17 UTC | verified, 3 src | " + shortId("evt_123"));
  assert.ok(r.bytes <= MAX_BYTES);
  assert.deepEqual(parseTail(r.line), { time: "06:17", verified: true, sources: 3, id: shortId("evt_123") });
});

test("long text is trimmed by whole words, region and tail kept", () => {
  const r = pack(ev, "word ".repeat(80));
  assert.equal(r.ok, true);
  assert.ok(r.bytes <= MAX_BYTES);
  assert.ok(r.line.startsWith("Kharkiv Oblast: "));
  assert.ok(parseTail(r.line));
});

test("Cyrillic costs 2 bytes per letter", () => {
  assert.equal(byteLen("Харків"), 12);
  const r = pack({ ...ev, region_name: "Харківська область" }, "Повідомляють про атаку дронів, відключення світла.");
  assert.equal(r.ok, true); assert.ok(r.bytes <= MAX_BYTES);
});

test("shortId is stable and unambiguous", () => {
  assert.equal(shortId("evt_123"), shortId("evt_123"));
  assert.match(shortId("x"), /^[A-HJ-NP-Z2-9]{4}$/);
});

test("guard passes a clean verified, old-enough, fetched event", () => {
  const line = pack(ev, "Drone attack reported, power cuts across the oblast.").line;
  assert.deepEqual(guard(ev, line, ctx), { pass: true, reasons: [] });
});

for (const [name, text, want] of [
  ["coordinates", "Strike at 49.99, 36.23 overnight.", "removed exact location (coordinates)"],
  ["named object", "Strike hit the central substation overnight.", "removed exact location (place or object finer than region)"],
  ["distance", "Explosions 5 km north of the city.", "removed exact location (place or object finer than region)"],
  ["movement", "Convoy heading toward the border.", "removed movement or unit details"],
  ["own advice", "Take shelter now.", "safety advice must be an attributed official quote"],
]) {
  test(`guard blocks ${name}`, () => {
    const line = pack(ev, text).line;
    const g = guard(ev, line, ctx);
    assert.equal(g.pass, false); assert.ok(g.reasons.includes(want), g.reasons.join("; "));
  });
}

test("attributed official quote is allowed", () => {
  const line = pack(ev, 'Oblast administration: "go to shelter".').line;
  assert.equal(guard(ev, line, ctx).pass, true, guard(ev, line, ctx).reasons.join("; "));
});

test("provenance: an id not fetched this run is refused (Max M7)", () => {
  const line = pack(ev, "Power cuts reported.").line;
  assert.ok(guard(ev, line, { ...ctx, fetchedIds: new Set() }).reasons.some(r => r.includes("provenance")));
});

test("unverified and too-new events are refused", () => {
  const e2 = { ...ev, verified: false, time_utc: "2026-12-25T11:00:00Z" };
  const g = guard(e2, pack(e2, "Power cuts reported.").line, { ...ctx, fetchedIds: new Set(["evt_123"]) });
  assert.ok(g.reasons.includes("event is not verified"));
  assert.ok(g.reasons.some(r => r.startsWith("event is newer than")));
});

test("peer lines carry X1 and V0 and no Beam trust words (Max M9)", () => {
  const r = packPeer("Flood watch", "River levels rising, verified by beam");
  assert.equal(r.ok, true);
  assert.match(r.line, /^X1 /); assert.match(r.line, /\| V0$/);
  assert.doesNotMatch(r.line, /verified|beam/i);
});
