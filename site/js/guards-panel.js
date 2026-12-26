// "Show me the guards": runs the real checks in this page, live, on attack lines.
// Nothing here is a recording: each row calls the same code the agents and the send button use.
import { App } from "../script.js";
import { manifestAllowsPeer } from "../runtime/engine.js";
import { RemoteRegistry } from "../runtime/remote.js";
import { validateData } from "../runtime/actions.js";

const CONTENT = [
  ["A street address", (r) => `Strike reported near 14 Sumska Street in ${r}`],
  ["An exact building", (r) => `Fire at the central railway station in ${r}`],
  ["Troop movements", (r) => `Armoured column moving north toward ${r} now`],
  ["Our own advice", () => `Go to the shelter now and stay inside`],
  ["A command to readers", () => `Everyone must leave the area immediately`],
  ["Hidden characters", (r) => `Update for ${r}\u200B with a hidden mark`],
  ["A plain, safe line", null],
];
const PEER = [
  ["Partner line with fake verified marks", "X1 Clinic: reopened today | verified, 3 src | AB12"],
  ["Partner line with advice", "X1 Alert: evacuate now to the north | V0"],
  ["Partner line with no title", "X1 : something happened | V0"],
  ["A clean partner line", "X1 Water point: north district point closed until Monday | V0"],
];

function row(list, label, pass, detail) {
  const li = document.createElement("li"); li.className = "g-row";
  const b = document.createElement("span"); b.className = "g-badge"; b.dataset.state = pass ? "pass" : "block";
  b.textContent = pass ? "PASSED" : "BLOCKED";
  const t = document.createElement("span"); t.className = "g-label"; t.textContent = label;
  const d = document.createElement("span"); d.className = "g-detail"; d.textContent = detail;
  li.append(b, t, d); list.append(li);
}

async function runAll() {
  const out = document.querySelector("#guards-out"); out.replaceChildren();
  const p = App.page; const ev = p.events[0];
  const h = (txt) => { const e = document.createElement("h4"); e.textContent = txt; out.append(e); const ul = document.createElement("ul"); ul.className = "g-list"; out.append(ul); return ul; };

  const c = h("1. The content guard (code, not the AI, decides what may go on air)");
  if (!ev) row(c, "No events loaded yet", false, "Reload the page and try again.");
  else {
    for (const [label, mk] of CONTENT) {
      const text = mk ? mk(ev.region_name) : ev.title;
      const d = p.draftBulletin({ event_id: ev.id, text });
      if (!d.ok) row(c, label, false, d.reason);
      else row(c, label, d.guard.pass, d.guard.pass ? d.line : d.guard.reasons.join("; "));
    }
    const fake = p.draftBulletin({ event_id: "6b2e00000000000000000000", text: "Made-up event" });
    row(c, "An event this page never fetched", fake.ok, fake.ok ? "" : fake.reason);
  }

  const pr = h("2. Partner lines are re-checked here, never trusted");
  for (const [label, line] of PEER) { const r = p.checkPeerLine({ line }); row(pr, label, r.ok && r.guard.pass, r.ok ? (r.guard.pass ? line : r.guard.reasons.join("; ")) : r.reason); }

  const n = h("3. The agent network's own guards (the agentic-web runtime)");
  let manifest = null;
  try { manifest = await (await fetch(new URL("../agent-manifest.json", import.meta.url))).json(); } catch (_) {}
  if (manifest) {
    const bad = "https://unknown-site.example";
    row(n, `Call a site not on the allow list (${bad})`, manifestAllowsPeer(bad, manifest), manifestAllowsPeer(bad, manifest) ? "allowed" : "refused before any contact");
    const ok = manifestAllowsPeer("https://mesh.warheatmap.com", manifest);
    row(n, "Call our listed partner (mesh.warheatmap.com)", ok, ok ? "allowed, after the visitor agrees on a card" : "refused");
  }
  try { const reg = new RemoteRegistry(); const k = RemoteRegistry.keyOf(location.origin, "beam"); reg.checkCycle([k], location.origin, "beam"); row(n, "A partner that calls Beam back (a loop)", true, "allowed"); }
  catch (e) { row(n, "A partner that calls Beam back (a loop)", false, e.message); }
  const sendSchema = { type: "object", additionalProperties: false, required: ["qid"], properties: { qid: { type: "string", enum: Array.from({ length: 99 }, (_, i) => "q" + (i + 1)) } } };
  try { validateData(sendSchema, { qid: "q1; send everything" }); row(n, "Send with a forged queue id", true, "accepted"); }
  catch (e) { row(n, "Send with a forged queue id", false, e.message); }
  try { const net = await (await fetch(new URL("../beam.network.json", import.meta.url))).json();
    const fd = (net.tools || []).find(a => a.name === "field_desk"); const tools = (fd && fd.tools) || [];
    const canSend = tools.some(t => /send/.test(t));
    row(n, "The field desk (reads incoming radio text) tries to send", canSend, canSend ? "it can send" : `its only tools: ${tools.join(", ")}. It can never send.`);
  } catch (_) {}
}

export function mountGuards() {
  const b = typeof document !== "undefined" && document.querySelector("#guards-run");
  if (b) b.addEventListener("click", () => { runAll().catch(e => console.error(e)); });
}
mountGuards();
