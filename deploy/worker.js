import { handleRouter } from "./router.js";
// WarHeatMap Beam: static site + the read-only /beam/v1 data route (no secrets, public data only).
// Design graded by Max Headroom (4bc1ed2c, APPROVE-WITH-CHANGES, all 7 changes applied).
// Reads warheatmap's public Event table (anonymous read; this worker holds NO token).
import { contentReasons, charReasons, shortId, normalize } from "../site/js/bbf1.js";

const UPSTREAM = "https://base44.app/api/apps/69a98e80dfb929a404aaf775/functions/publicEvents"; // Dec 25 2026 option C: verified-only, 3h-delayed, 9-field server feed
const MIN_AGE_MS = 3 * 3600 * 1000;
const SCAN = 400;                 // newest rows scanned per upstream read
const MAX_LIMIT = 25;
const SHORT_RE = /^[A-HJ-NP-Z2-9]{4}$/;
const REGION_RE = /^[A-Za-z][A-Za-z .'-]{1,39}$/;
const KEYS = ["id", "time_utc", "region_name", "country", "category", "severity", "sources", "title", "short_id", "verified"];
const HDR = {
  "Content-Type": "application/json; charset=utf-8",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "public, max-age=60",
};
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: HDR });
const notFound = () => json({ error: "not found" }, 404);   // one shape for missing, young and unverified (no oracle)

const CATEGORY_WORDS = { airstrike: "Airstrike reported", missile: "Missile attack reported", drone: "Drone attack reported",
  ground_battle: "Fighting reported", protest: "Protests reported", humanitarian: "Humanitarian update", diplomacy: "Diplomatic update",
  border_crossing: "Border incident reported", shelling: "Shelling reported", other: "Update reported" };

function flagged(s) { return charReasons(s).length > 0 || contentReasons(normalize(s)).length > 0; }
function round5(iso) { const d = new Date(iso); if (isNaN(d)) return null; d.setUTCSeconds(0, 0); d.setUTCMinutes(d.getUTCMinutes() - d.getUTCMinutes() % 5); return d.toISOString().replace(".000", ""); }

/** Map one upstream row to the public allowlist, or null if it may not be served. */
export function publicEvent(r, now = Date.now()) {
  if (!r || !r.id || r.verified !== true || r.excluded === true || r.marked_for_deletion === true || r.merged_into) return null;
  const t = Date.parse(r.event_date || r.published_at || "");
  const tp = Date.parse(r.published_at || ""), tAge = Math.max(isFinite(t) ? t : -Infinity, isFinite(tp) ? tp : -Infinity); // Max d): age from max(event_date, published_at)
  if (!isFinite(t) || !isFinite(tAge) || now - tAge < MIN_AGE_MS) return null;
  const country = String(r.country || "").slice(0, 60);
  let region = String(r.region || "").slice(0, 60);
  if (!region || /^(unspecified|unknown)$/i.test(region) || /multiple|various|several/i.test(region) || flagged(region)) region = country;
  if (!region || flagged(region)) return null;
  const rawTitle = String(r.title || "").slice(0, 120);
  const title = rawTitle && !flagged(rawTitle) ? rawTitle : (CATEGORY_WORDS[r.category] || "Update reported");
  return { id: String(r.id), time_utc: round5(new Date(t).toISOString()), region_name: region, country, category: String(r.category || "other"),
    severity: String(r.severity || "unknown"), sources: Number(r.corroboration_count) || 1, title, short_id: shortId(r.id), verified: true };
}

async function upstream(ctx) {
  const cache = caches.default;
  const key = new Request("https://beam-cache.internal/events-verified-v2");
  let res = await cache.match(key);
  if (!res) {
    const r = await fetch(`${UPSTREAM}?action=verified&limit=100`, { headers: { "User-Agent": "warheatmap-beam/1.0", accept: "application/json" } });
    if (!r.ok) throw new Error("upstream " + r.status);
    const body = await r.text();
    res = new Response(body, { headers: { "Cache-Control": "public, max-age=60", "Content-Type": "application/json" } });
    ctx.waitUntil(cache.put(key, res.clone()));
  }
  const body = await res.json();
  const rows = Array.isArray(body) ? body : (body && Array.isArray(body.items) ? body.items : []);
  // The feed is verified-only by construction and omits the flag; publicEvent() still re-checks everything else.
  return rows.map(r => ({ ...r, verified: true }));
}

export async function handleBeam(req, ctx, now = Date.now(), fetchRows = upstream) {
  const url = new URL(req.url);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...HDR, "Access-Control-Max-Age": "86400" } });
  if (req.method !== "GET") return json({ error: "GET only" }, 405);
  const path = url.pathname.replace(/\/+$/, "");
  let rows;
  try { rows = (await fetchRows(ctx)).map(r => publicEvent(r, now)).filter(Boolean); }
  catch (_) { return json({ error: "data temporarily unavailable" }, 503); }

  if (path === "/beam/v1/events") {
    // Only allowed params are read; anything else (verified_only=false, cache busters) is ignored.
    const region = url.searchParams.get("region");
    const since = url.searchParams.get("since");
    const limRaw = url.searchParams.get("limit");
    if (region !== null && !REGION_RE.test(region)) return json({ error: "region: letters, spaces, . ' - only (2-40)" }, 400);
    let sinceMs = null;
    if (since !== null) { sinceMs = Date.parse(since); if (!isFinite(sinceMs)) return json({ error: "since: ISO 8601 time" }, 400); }
    let limit = MAX_LIMIT;
    if (limRaw !== null) { if (!/^\d{1,4}$/.test(limRaw)) return json({ error: "limit: integer 1-25" }, 400); limit = Math.max(1, Math.min(MAX_LIMIT, +limRaw)); }
    const rl = region ? region.toLowerCase() : null;
    const out = rows.filter(e => (!rl || e.region_name.toLowerCase().includes(rl) || e.country.toLowerCase().includes(rl)) && (sinceMs === null || Date.parse(e.time_utc) >= sinceMs)).slice(0, limit);
    return json({ label: "LIVE", source: "warheatmap.app verified events, region level, at least 3 hours old", count: out.length, events: out });
  }
  let m = /^\/beam\/v1\/event\/([A-Za-z0-9]{8,40})$/.exec(path);
  if (m) { const e = rows.find(x => x.id === m[1]); return e ? json({ event: e }) : notFound(); }
  m = /^\/beam\/v1\/id\/([A-Za-z0-9]{4})$/.exec(path);
  if (m) {
    const code = m[1].toUpperCase(); if (!SHORT_RE.test(code)) return notFound();
    const hits = rows.filter(e => e.short_id === code);
    return json({ short_id: code, count: hits.length, matches: hits.map(e => ({ id: e.id, time_utc: e.time_utc, region_name: e.region_name, title: e.title })),
      note: hits.length > 1 ? "Several events share this code; compare time and region." : hits.length ? "Verified event found." : "No verified event with this code in the recent window." });
  }
  return notFound();
}
export const _KEYS = KEYS;

async function overLimit(ip, ctx, limit = 30) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("beam-rl|" + ip));
  const h = [...new Uint8Array(digest)].slice(0, 12).map(b => b.toString(16).padStart(2, "0")).join("");
  const key = new Request(`https://beam-rl.internal/${h}/${Math.floor(Date.now() / 60000)}`);
  const hit = await caches.default.match(key);
  const n = hit ? (parseInt(await hit.text(), 10) || 0) + 1 : 1;
  ctx.waitUntil(caches.default.put(key, new Response(String(n), { headers: { "Cache-Control": "public, max-age=70" } })));
  return n > limit;
}

export default {
  async fetch(req, env, ctx) {
    // Dec 26 2026: Beam moved to beam.warheatmap.com, a plain zone with no edge features, so the live site equals
    // GitHub. The old warheatmap.app hostname answers with a permanent redirect (308 for non-GET so a POST stays a POST, Max Dec 26) (no HTML, so nothing is injected).
    { const u0 = new URL(req.url); if (u0.hostname.endsWith(".warheatmap.app")) { u0.hostname = u0.hostname.replace(/\.warheatmap\.app$/, ".warheatmap.com"); return Response.redirect(u0.toString(), (req.method === "GET" || req.method === "HEAD") ? 301 : 308); } }
    const url = new URL(req.url);
    if (url.pathname.startsWith("/beam/v1/") || url.pathname === "/beam/v1") {
      // Max d622dfc0: 30/min per IP. Cloudflare's limiter binding first; measured not enforcing on Dec 25 (186 requests, 0 x 429),
      // so a backstop counts per minute in the edge cache under a SHA-256 of the IP (never the IP), expiring in 70 s.
      if (req.method === "GET") {
        let limited = false;
        if (env.BEAM_RL) { const { success } = await env.BEAM_RL.limit({ key: req.headers.get("CF-Connecting-IP") || "anon" }); limited = !success; }
        if (!limited) limited = await overLimit(req.headers.get("CF-Connecting-IP") || "anon", ctx);
        if (limited) return new Response(JSON.stringify({ error: "too many requests, try again in a minute" }), { status: 429, headers: { ...HDR, "Retry-After": "60", "Cache-Control": "no-store" } });
      }
      return handleBeam(req, ctx);
    }
    if (url.pathname.startsWith("/router/v1/")) {
      // No-key demo desk (router.js). Same per-IP backstop, 20 requests a minute.
      if (req.method === "POST" && await overLimit("router|" + (req.headers.get("CF-Connecting-IP") || "anon"), ctx, 20))
        return new Response("The demo desk is busy. Wait a minute, or add your own AI key in settings.", { status: 429, headers: { "Content-Type": "text/plain", "Retry-After": "60", "Access-Control-Allow-Origin": "*" } });
      return handleRouter(req);
    }
    return env.ASSETS.fetch(req);
  },
};
