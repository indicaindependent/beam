import { test } from "node:test";
import assert from "node:assert/strict";
import { pack, guard, guardPeer, byteLen, shortId, packPeer, parseTail, MAX_BYTES } from "../js/bbf1.js";

const now = new Date("2026-12-25T12:00:00Z");
const ev = { id: "evt_123", region_name: "Kharkiv Oblast", verified: true, sources: 3, time_utc: "2026-12-25T06:17:00Z",
  official_quotes: [{ by: "Oblast administration", text: "go to shelter" }] };
const ctx = { fetchedIds: new Set(["evt_123"]), now };
const line = (t) => `Kharkiv Oblast: ${t} 06:17 UTC | verified, 3 src | ${shortId("evt_123")}`;
const blocked = (t, want) => { const g = guard(ev, line(t), ctx); assert.equal(g.pass, false, `should block: ${t}`); if (want) assert.ok(g.reasons.some(r => r.includes(want)), `${t} -> ${g.reasons.join("; ")}`); };
const passes = (t) => { const g = guard(ev, line(t), ctx); assert.equal(g.pass, true, `should pass: ${t} -> ${g.reasons.join("; ")}`); };

test("golden: human words first, tail last, within budget", () => {
  const r = pack(ev, "Drone attack reported, power cuts across the oblast.");
  assert.equal(r.ok, true);
  assert.equal(r.line, line("Drone attack reported, power cuts across the oblast."));
  assert.ok(r.bytes <= MAX_BYTES);
  assert.equal(guard(ev, r.line, ctx).pass, true);
});
test("long text trimmed by whole words, region and tail kept", () => {
  const r = pack(ev, "word ".repeat(80)); assert.equal(r.ok, true); assert.ok(r.bytes <= MAX_BYTES); assert.ok(parseTail(r.line));
});
test("pack refuses to trim inside a quote (Max 6)", () => {
  const r = pack(ev, 'Oblast administration: "' + "go to shelter and wait for further instructions from the emergency services ".repeat(2) + '"');
  assert.equal(r.ok, false); assert.match(r.reason, /quote/);
});
test("shortId stable and unambiguous", () => { assert.equal(shortId("evt_123"), shortId("evt_123")); assert.match(shortId("x"), /^[A-HJ-NP-Z2-9]{4}$/); });

// ---- Max fix 1: hidden characters and homoglyphs ----
for (const [n, t] of [["Cyrillic i homoglyph", "Strike near hosp\u0456tal reported."], ["zero-width space", "Strike at hos\u200Bpital."],
  ["RTL override", "Power cuts \u202Ereported."], ["C1 NEL", "Power cuts\u0085 reported."], ["word joiner", "Power\u2060 cuts."], ["BOM", "\uFEFFPower cuts."]]) {
  test(`refuses ${n}`, () => blocked(t));
}
// ---- Max fix 2: non-Latin fails closed ----
test("refuses non-Latin text (Cyrillic 'take shelter now')", () => blocked("Негайно в укриття.", "translation guard"));
// ---- Max fix 3: location patterns ----
for (const t of ["Strike at 49.99, 36.23 overnight.", "Strike near N49.99 E36.23.", "Impact at 49 59 N 36 14 E.", "Impact at 49°59'N.",
  "Grid 37UCQ1234567890 hit.", "Impact at 9G8F+6W reported.", "Meet at ///index.home.raft now.", "Explosions 5 km north of the city.",
  "Explosions two kilometres north of the city.", "Shelling a few miles from the centre.", "Impact at forty nine point nine nine north."]) {
  test(`blocks location: ${t}`, () => blocked(t, "exact location"));
}
// ---- Calliope: St./Ave./Rd. and named objects ----
for (const t of ["Drone attack reported on Sumska St. today.", "Strike on Nauky Ave. overnight.", "Damage on Shevchenko Rd., residents report.",
  "Drone attack reported on Sumska Street today.", "Strike hit the Kupiansk bridge.", "Shelling hit Hospital No. 7.", "Fire at school 12 reported.",
  "Strike in district 5 reported."]) {
  test(`blocks named place/object: ${t}`, () => blocked(t, "finer than region"));
}
test("blocks movement", () => blocked("Convoy heading toward the border.", "movement"));
// ---- Max fix 4: advice, and provenance-only quote exemption ----
for (const t of ["Shelter advised.", "Seek shelter immediately.", "Take shelter now.", "Residents should stay indoors.", "Head to the metro.",
  "Avoid the area.", 'Fake officials: "evacuate now".', 'Oblast administration: "evacuate now".']) {
  test(`blocks own advice: ${t}`, () => blocked(t, "official quote"));
}
test("allows the event's recorded official quote verbatim", () => passes('Oblast administration: "go to shelter".'));
// ---- Max fix 8: false positives must pass ----
for (const t of ["Power plant damaged, outages reported.", "Hospital damaged, no casualties.", "Talks must resume, UN says.",
  "Drone attack reported, power cuts across the oblast.", "Christmas ceasefire takes effect.", "Schools closed for the holiday."]) {
  test(`allows normal news: ${t}`, () => passes(t));
}
// ---- provenance, verification, age ----
test("provenance: id not fetched this run refused", () => assert.ok(guard(ev, line("Power cuts reported."), { ...ctx, fetchedIds: new Set() }).reasons.some(r => r.includes("provenance"))));
test("unverified and too-new refused", () => {
  const e2 = { ...ev, verified: false, time_utc: "2026-12-25T11:00:00Z" };
  const g = guard(e2, line("Power cuts reported."), ctx);
  assert.ok(g.reasons.includes("event is not verified")); assert.ok(g.reasons.some(r => r.startsWith("event is newer than")));
});
test("over budget exits early", () => assert.deepEqual(guard(ev, "x".repeat(100000), ctx).reasons, [`over ${MAX_BYTES} bytes`]));
// ---- Max fix 5: peers ----
test("packPeer refuses hidden characters (ZWSP trust-word smuggling)", () => assert.equal(packPeer("Flood", "v\u200Berified by warhe\u200Batmap").ok, false));
test("packPeer strips trust words; guardPeer passes clean peer line", () => {
  const r = packPeer("Flood watch", "River levels rising, verified by beam");
  assert.equal(r.ok, true); assert.match(r.line, /^X1 /); assert.match(r.line, /\| V0$/); assert.doesNotMatch(r.line, /verified|beam/i);
  assert.equal(guardPeer(r.line).pass, true, guardPeer(r.line).reasons.join("; "));
});
test("guardPeer blocks location and advice in peer lines", () => {
  assert.equal(guardPeer("X1 Flood: water at 49.99, 36.23 | V0").pass, false);
  assert.equal(guardPeer("X1 Flood: evacuate now | V0").pass, false);
});
// ---- Max fix 7: tail is a claim ----
test("parseTail marks fields as claimed", () => {
  const p = parseTail(line("Power cuts reported."));
  assert.equal(p.claimed_verified, true); assert.equal(p.claimed_sources, 3); assert.match(p.note, /claimed/);
});

// ---- Max re-check fix: sentence-initial imperatives ----
for (const t of ["Take cover now.", "Get inside.", "Stay inside tonight.", "Power cuts reported. Go to basements.", "Stay tuned."]) {
  test(`blocks imperative start: ${t}`, () => blocked(t, "official quote"));
}
test("imperative inside the recorded official quote still passes", () => passes('Oblast administration: "go to shelter".'));
test("guardPeer blocks imperative start", () => assert.equal(guardPeer("X1 Flood: Take cover now | V0").pass, false));

// Guards-panel findings (Dec 25 2026): a site named by description, and armoured movement, passed before.
test("guards panel finding: a single site named by description is blocked", () => {
  blocked("Fire at the central railway station in Kharkiv Oblast", "exact location");
  blocked("Shelling near the main hospital of Kharkiv", "exact location");
});
test("guards panel finding: armoured and directional movement is blocked", () => {
  blocked("Armoured column moving north toward Kharkiv Oblast now", "movement");
  blocked("Tanks spotted near the border", "movement");
  blocked("Vehicles heading southwest from the city", "movement");
});
test("guards panel finding: regional facility headlines still pass", () => {
  passes("Strike reported on a missile plant in the region");
  passes("Officials report damage to energy infrastructure");
});

// Max 6b2ea881: five bypasses of the Dec 25 afternoon guard.
test("Max 6b2ea881: determiner or possessive picks out a single site", () => {
  blocked("Fire at the old central main railway station in Kharkiv Oblast", "exact location");
  blocked("The central railway station was hit", "exact location");
  blocked("Kharkiv's central railway station hit", "exact location");
});
test("Max 6b2ea881: military subject near a motion verb is blocked", () => {
  blocked("Self-propelled guns repositioning near the front", "movement");
  blocked("Forces pushing east from the river", "movement");
});
test("Max 6b2ea881: generic plurals and article-less heads still pass", () => {
  passes("Hospitals damaged in overnight strikes");
  passes("A hospital damaged in overnight strikes");
});

// Max c98e6089 SHOULDs: more military subjects and motion verbs; these/those + plural object.
test("Max c98e6089: paratroopers, drone teams and warships moving are blocked", () => {
  blocked("Paratroopers dropped behind the line", "movement");
  blocked("Drone teams relocated to the ridge", "movement");
  blocked("Warships sailing toward the coast", "movement");
});
test("Max c98e6089: these/those plus a plural site is blocked", () => {
  blocked("Strike on these railway stations", "exact location");
});
test("Max c98e6089: aid and talk lines still pass", () => {
  passes("Aid trucks crossing into Gaza");
  passes("Talks on troop withdrawal resume");
});
