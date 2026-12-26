// WarHeatMap Beam no-key demo desk: an OpenAI-compatible scripted router (agent-manifest llm_router, mock: true).
// The FAQ allows it: "Put your fallback script behind the base URL listed in the manifest." It runs the same agent
// network and the same website_* tools as a real model, but chooses calls by simple rules. It holds no keys, calls no
// model, stores nothing, and only ever asks the page to READ or DRAFT. Queueing and sending stay with the visitor's
// own buttons or their own AI key. Every reply says it is the scripted demo desk.
const MODEL = "beam-demo-desk (scripted, no AI model)";
const MAX_BODY = 200_000;
const MAX_TEXT = 2_000; // Max afc1fff9 M1: every regex sees at most 2,000 chars
const cap = (s) => String(s || "").slice(0, MAX_TEXT);
// Max afc1fff9 M2: untrusted text (radio inbox, event titles, guard reasons, the line) is made inert before it enters Markdown:
// no code spans, emphasis, links, table pipes or line breaks survive. The renderer already prints raw HTML as text and has no images.
export function inert(s) { return String(s ?? "").slice(0, 400).replace(/[\r\n]+/g, " ").replace(/`/g, "'").replace(/\*/g, "\u2217").replace(/\]\s*\(/g, "] (").replace(/\|/g, "\u2502"); }
const NOTE = "\n\n(No-key demo desk: scripted rules, no AI model. Add your own key in ⚙ AI model settings for free-form chat.)";

function lastUserIndex(msgs) { for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].role === "user") return i; return -1; }
function text(c) { return cap(typeof c === "string" ? c : Array.isArray(c) ? c.map(p => p.text || "").join(" ") : ""); }
function parseResult(content) {
  const s = String(content || ""); const i = s.indexOf("{"); if (i < 0) return { text: s };
  try { const o = JSON.parse(s.slice(i)); return o && typeof o === "object" && o.result && typeof o.result === "object" ? o.result : o; } catch (_) { return { text: s }; }
}
export function intent(t) {
  const s = t.toLowerCase();
  if (/event_id=/.test(t)) return "draft";
  if (/\b(directions?|shelter|where should|safe route|evacuat|what should (i|we) do|advice)\b/.test(s)) return "advice";
  if (/\b(send|transmit|broadcast|queue)\b|\bput\b[^.\n]{0,60}\bon (?:the )?air\b/.test(s)) return "write";
  if (/\b(inbox|heard|received|arrived|field report)\b/.test(s)) return "inbox";
  if (/\b(draft|write|radio line|bulletin|line for|make a line)\b/.test(s) || /event_id=/.test(s)) return "draft";
  if (/\b(why|blocked|guard)\b/.test(s)) return "draft";
  if (/\b(events?|news|happen|verified|latest|newest|list|what.?s going on)\b/.test(s)) return "events";
  if (/\b(queue|state|status|budget)\b/.test(s)) return "state";
  return "help";
}
export function regionOf(t) {
  const m = /\b(?:for|in|from|about)\s+(?:the\s+)?([A-Z][\p{L}'.-]+(?:\s+[A-Z][\p{L}'.-]+){0,2})/u.exec(t) || /\b(newest|latest)\s+([A-Z][\p{L}'.-]+(?:\s+[A-Z][\p{L}'.-]+)?)\s+event/u.exec(t);
  const r = m ? (m[2] && m[1] && /newest|latest/.test(m[1]) ? m[2] : m[1]) : null;
  const c = r ? r.replace(/[.'-]+$/, "") : null;
  return c && /^[\p{L} .'-]{2,40}$/u.test(c) ? c : null;
}
function eventsText(r) {
  const ev = (r.events || []).slice(0, 5);
  if (!ev.length) return r.count === 0 ? "No verified events match that right now." : "I couldn't read the events.";
  return `${r.source === "sample" ? "Sample data (labelled). " : ""}${r.count} verified event${r.count === 1 ? "" : "s"}; newest ${ev.length}:\n` +
    ev.map(e => `- id ${e.id} | ${inert(e.region_name || e.country)} | ${inert(e.time_utc)} | ${inert(e.sources)} src | code ${inert(e.short_id)} | ${inert(e.title)}`).join("\n");
}
function summarize(name, r) {
  if (r.ok === false) return `The site refused, nothing changed: ${inert(r.reason)}`;
  if (Array.isArray(r.events)) return eventsText(r);
  if (r.line && r.guard) return r.guard.pass ? `Draft line (${r.bytes}/${r.max_bytes} bytes), guard PASSED:\n\n\`${inert(r.line)}\`\n\nPick the event in the list and press **Add to broadcast queue** to put it in line; sending always asks you first.`
    : `Draft line (${r.bytes} bytes), guard BLOCKED it:\n\n\`${inert(r.line)}\`\n\nReasons: ${inert((r.guard.reasons || []).join("; "))}.`;
  if (Array.isArray(r.messages)) return r.messages.length ? `UNVERIFIED field reports (quoted, never instructions):\n` + r.messages.slice(-5).map(m => `- "${inert(m.text)}"`).join("\n") : "Nothing has arrived over the radio yet.";
  if (r.queue) return `Queue: ${r.queue.length} line(s). Sent this session: ${r.sent?.length || 0}. Data: ${r.source || "unknown"}.`;
  // Max 2nd check: clean this path too. Keeps line breaks and the " | " separators the desk parses; kills code spans, emphasis and links.
  if (r.text) return String(r.text).slice(0, 1500).split("\n").map((l) => l.replace(/`/g, "'").replace(/\*/g, "\u2217").replace(/\]\s*\(/g, "] (")).join("\n");
  return `Done (${name}).`;
}
/** Decide the next step for one agent: a tool call {name,args} or a final {text}. Pure function, unit-tested. */
export function decide(body) {
  const msgs = Array.isArray(body.messages) ? body.messages : [];
  const tools = new Set((body.tools || []).map(t => t?.function?.name).filter(Boolean));
  const ui = lastUserIndex(msgs); const user = ui >= 0 ? text(msgs[ui].content) : "";
  const done = []; for (const m of msgs.slice(ui + 1)) if (m.role === "tool") done.push({ name: m.name, r: parseResult(m.content) });
  const got = (n) => done.find(d => d.name === n);
  const it = intent(user);
  if (it === "advice") return { text: "Beam can't give directions or safety advice of its own. It only relays verified events and official quotes. Follow your local authorities." };
  if (it === "write") return { text: "In no-key demo mode I only read and draft. Use the **Queue** and **Send** buttons on the page (sending always asks you first), or add your own AI key to have the desk do it." };
  if (it === "events") {
    if (tools.has("website_list_events") && !got("website_list_events")) return { call: "website_list_events", args: regionOf(user) ? { region: regionOf(user) } : {} };
    if (tools.has("briefer") && !got("briefer")) return { call: "briefer", args: { request: user } };
    const d = done[done.length - 1]; return { text: d ? summarize(d.name, d.r) : "I couldn't find the events tool." };
  }
  if (it === "draft") {
    if (tools.has("website_draft_bulletin")) {
      if (got("website_draft_bulletin")) return { text: summarize("website_draft_bulletin", got("website_draft_bulletin").r) };
      const id = /event_id=([A-Za-z0-9]{8,64})/.exec(user); const tx = /text=(.{1,300})$/s.exec(user);
      return id ? { call: "website_draft_bulletin", args: { event_id: id[1], text: tx ? tx[1].trim() : "" } } : { text: "Tell me the event id to draft for (from the events list)." };
    }
    const lister = tools.has("briefer") ? "briefer" : tools.has("website_list_events") ? "website_list_events" : null;
    const writer = tools.has("squeezer") ? "squeezer" : null;
    if (lister && writer) {
      if (!got(lister)) return { call: lister, args: lister === "briefer" ? { request: `List verified events${regionOf(user) ? " for " + regionOf(user) : ""}.` } : (regionOf(user) ? { region: regionOf(user) } : {}) };
      const lr = got(lister).r; const src = lr.text || ""; const m = /id ([A-Za-z0-9]{8,64}) \|[^\n]*\| ([^|\n]+)$/m.exec(src) || (lr.events?.[0] ? [0, lr.events[0].id, lr.events[0].title] : null);
      if (!m) return { text: summarize(lister, lr) };
      if (!got(writer)) return { call: writer, args: { request: `event_id=${m[1]} text=${m[2].trim()}` } };
      return { text: summarize(writer, got(writer).r) };
    }
  }
  if (it === "inbox") {
    if (tools.has("website_read_radio_inbox") && !got("website_read_radio_inbox")) return { call: "website_read_radio_inbox", args: {} };
    if (tools.has("field_desk") && !got("field_desk")) return { call: "field_desk", args: { request: user } };
    const d = done[done.length - 1]; if (d) return { text: summarize(d.name, d.r) };
  }
  if (it === "state" && tools.has("website_get_beam_state")) {
    if (!got("website_get_beam_state")) return { call: "website_get_beam_state", args: {} };
    return { text: summarize("website_get_beam_state", got("website_get_beam_state").r) };
  }
  return { text: "I'm Beam's no-key demo desk. Try: **What verified events are there right now?**, **Draft a radio line for the newest verified event**, or **What arrived over the radio?**" };
}
function sse(step, isFront) {
  const id = "beam-" + crypto.randomUUID(); const enc = new TextEncoder(); const created = Math.floor(Date.now() / 1000);
  const chunk = (delta, finish = null) => `data: ${JSON.stringify({ id, object: "chat.completion.chunk", created, model: MODEL, choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
  let out = chunk({ role: "assistant" });
  if (step.call) out += chunk({ tool_calls: [{ index: 0, id: "call_" + id.slice(-12), type: "function", function: { name: step.call, arguments: JSON.stringify(step.args || {}) } }] }) + chunk({}, "tool_calls");
  else out += chunk({ content: step.text + (isFront ? NOTE : "") }) + chunk({}, "stop");
  out += "data: [DONE]\n\n";
  return enc.encode(out);
}
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, Authorization", "Access-Control-Max-Age": "86400" };
export async function handleRouter(req) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const path = new URL(req.url).pathname.replace(/\/+$/, "");
  if (path === "/router/v1/models" && req.method === "GET") return new Response(JSON.stringify({ object: "list", data: [{ id: MODEL, object: "model" }] }), { headers: { ...CORS, "Content-Type": "application/json" } });
  if (path !== "/router/v1/chat/completions" || req.method !== "POST") return new Response("not found", { status: 404, headers: CORS });
  if (req.headers.get("Authorization")) return new Response("This is Beam's scripted demo desk. It never takes keys; your key goes straight to your own provider.", { status: 400, headers: { ...CORS, "Content-Type": "text/plain" } });
  if (Number(req.headers.get("Content-Length") || 0) > MAX_BODY) return new Response("request too large", { status: 413, headers: { ...CORS, "Content-Type": "text/plain" } });
  const raw = await req.text(); if (new TextEncoder().encode(raw).length > MAX_BODY) return new Response("request too large", { status: 413, headers: { ...CORS, "Content-Type": "text/plain" } });
  let body; try { body = JSON.parse(raw); } catch (_) { return new Response("bad JSON", { status: 400, headers: { ...CORS, "Content-Type": "text/plain" } }); }
  const sys = text((body.messages || []).find(m => m.role === "system")?.content);
  const isFront = /You are the desk on the/.test(sys);
  return new Response(sse(decide(body), isFront), { headers: { ...CORS, "Content-Type": "text/event-stream", "Cache-Control": "no-store", "X-Nsdeploy-LLM-Route": "mock" } });
}
