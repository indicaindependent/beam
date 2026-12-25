// WarHeatMap Beam: Beam Bulletin Format v1 (BBF1) packer and safety guard.
// Pure functions, no network, no LLM. The model may PROPOSE wording; this code DISPOSES.
// Plan: WARHEATMAP_BEAM_PLAN_v3.0_FINAL_20261225.md sections 4.2, 4.3, 5 (Max M5-M7, Calliope M2).

export const MAX_BYTES = 140;          // design budget; real limit measured on hardware in M3
export const SHORT_BYTES = 110;        // short profile if the radio limit proves lower
export const MIN_AGE_HOURS = 3;        // Pete decision 2 (Dec 25 2026)

const enc = new TextEncoder();
/** UTF-8 byte length (what the radio actually carries). */
export function byteLen(s) { return enc.encode(String(s)).length; }

/** Stable 4-char uppercase ID from the warheatmap event id (checkable on warheatmap.app). */
export function shortId(eventId) {
  let h = 2166136261 >>> 0;
  for (const ch of String(eventId)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I confusion
  let out = "";
  for (let i = 0; i < 4; i++) { out += A[h % 32]; h = Math.floor(h / 32); }
  return out;
}

function hhmmUTC(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return null;
  return String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0") + " UTC";
}

/**
 * Pack one bulletin. Human words first, codes last; parser keys off the tail.
 * event: {id, region_name, verified, sources, time_utc}; text: the human sentence(s).
 * Returns {ok, line, bytes} or {ok:false, reason}.
 */
export function pack(event, text, { maxBytes = MAX_BYTES } = {}) {
  if (!event || !event.id) return { ok: false, reason: "no event id" };
  const t = hhmmUTC(event.time_utc);
  if (!t) return { ok: false, reason: "event has no valid time" };
  const tail = ` ${t} | ${event.verified ? "verified" : "UNVERIFIED"}, ${Number(event.sources) || 0} src | ${shortId(event.id)}`;
  const head = `${event.region_name}: `;
  let body = String(text || "").replace(/\s+/g, " ").trim();
  if (!body) return { ok: false, reason: "empty text" };
  let line = head + body + tail;
  if (byteLen(line) > maxBytes) {
    // trim whole words from the body only; never the region or the tail
    const words = body.split(" ");
    while (words.length > 1 && byteLen(head + words.join(" ") + "…" + tail) > maxBytes) words.pop();
    body = words.join(" ") + "…";
    line = head + body + tail;
    if (byteLen(line) > maxBytes) return { ok: false, reason: `cannot fit in ${maxBytes} bytes` };
  }
  return { ok: true, line, bytes: byteLen(line) };
}

/** Peer (mesh_bulletin) lines: X1 prefix, V0, no warheatmap ID, no Beam trust words (Max M9). */
export function packPeer(title, body, { maxBytes = MAX_BYTES } = {}) {
  let line = `X1 ${String(title || "").trim()}: ${String(body || "").replace(/\s+/g, " ").trim()} | V0`;
  line = line.replace(/\b(verified|warheatmap|beam)\b/gi, "").replace(/\s{2,}/g, " ");
  if (byteLen(line) > maxBytes) return { ok: false, reason: `peer line over ${maxBytes} bytes` };
  return { ok: true, line, bytes: byteLen(line) };
}

const COORD = /(-?\d{1,3}\.\d{2,})\s*[,;\s]\s*(-?\d{1,3}\.\d{2,})|\b\d{1,3}°\s*\d{0,2}['′]?\s*[NSEW]\b|\b(lat|lon|long|latitude|longitude|grid|MGRS)\b/i;
const PRECISE = /\b(\d+(\.\d+)?\s?(km|kilometres|kilometers|miles|mi|m)\s+(north|south|east|west|from|of)|street|st\.|avenue|ave\.|road|rd\.|district\s+\d|block\s+\d|building|hospital|school|factory|plant|base|airfield|depot|substation|bridge|checkpoint)\b/i;
const MOVEMENT = /\b(moving|advancing|heading|convoy|column|troops? (are|were) (at|near)|positions? (at|near)|unit|battalion|brigade|regiment|deploying|deployed to)\b/i;
const IMPERATIVE = /\b(go to|evacuate|leave|stay (inside|indoors|home)|take shelter|shelter now|move to|avoid|do not|don't|must|should)\b/i;
const QUOTED_OFFICIAL = /^(.*?)\b([A-Z][\w .'-]{1,40}(admin|administration|authorities|ministry|mayor|governor|officials?|government|police|emergency service|UN|OCHA|ICRC|Red Cross)[\w .'-]{0,30}):\s*["“][^"”]+["”]/;

/**
 * Safety guard. Returns {pass, reasons[]} with plain-language reasons (shown to judges).
 * ctx: {fetchedIds:Set, now:Date, minAgeHours}
 */
export function guard(event, line, ctx = {}) {
  const reasons = [];
  const now = ctx.now ? new Date(ctx.now) : new Date();
  const minAge = ctx.minAgeHours ?? MIN_AGE_HOURS;
  if (!event || !event.id) reasons.push("no source event");
  else {
    if (!(ctx.fetchedIds instanceof Set) || !ctx.fetchedIds.has(event.id)) reasons.push("event was not fetched from warheatmap in this run (provenance)");
    if (!event.verified) reasons.push("event is not verified");
    const ageH = (now - new Date(event.time_utc)) / 3600000;
    if (!(ageH >= minAge)) reasons.push(`event is newer than ${minAge} hours`);
  }
  const s = String(line || "");
  if (byteLen(s) > MAX_BYTES) reasons.push(`over ${MAX_BYTES} bytes`);
  if (/[\u0000-\u001f\u007f]/.test(s)) reasons.push("control characters");
  if (COORD.test(s)) reasons.push("removed exact location (coordinates)");
  if (PRECISE.test(s)) reasons.push("removed exact location (place or object finer than region)");
  if (MOVEMENT.test(s)) reasons.push("removed movement or unit details");
  if (IMPERATIVE.test(s) && !QUOTED_OFFICIAL.test(s)) reasons.push("safety advice must be an attributed official quote");
  if (/\bB1\b|\bX1\b/.test(s) && !/^X1 /.test(s) && /\| V0$/.test(s)) reasons.push("peer marker misuse");
  return { pass: reasons.length === 0, reasons };
}

/** Parse a received line (receiver side): tail fields only. */
export function parseTail(line) {
  const m = /(\d{2}:\d{2}) UTC \| (verified|UNVERIFIED), (\d+) src \| ([A-Z2-9]{4})$/.exec(String(line));
  return m ? { time: m[1], verified: m[2] === "verified", sources: +m[3], id: m[4] } : null;
}
