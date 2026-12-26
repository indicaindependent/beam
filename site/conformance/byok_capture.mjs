// Usage: BEAM_BYOK_TEST_KEY=sk-or-... node conformance/byok_capture.mjs  (needs a headless Chrome at /tmp/chrome-nosandbox). The key is read from the environment and never printed.
// BYOK session capture: does the visitor's key go ONLY to the provider? Prints hosts + booleans, never the key.
import { spawn } from "node:child_process";
const KEY = process.env.BEAM_BYOK_TEST_KEY, ROUTER = "https://openrouter.ai/api/v1", MODEL = process.env.MODEL || "z-ai/glm-5.3:free";
const PROMPTS = (process.env.PROMPTS || "Draft a radio line for the newest Haiti event").split("||");
const chrome = spawn("/tmp/chrome-nosandbox", ["--headless=new", "--remote-debugging-port=9333", "--no-first-run", "--user-data-dir=/tmp/byok-prof", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let ver; for (let i = 0; i < 40 && !ver; i++) { try { ver = await (await fetch("http://127.0.0.1:9333/json/version")).json(); } catch { await sleep(250); } }
const tgt = await (await fetch("http://127.0.0.1:9333/json/new?about:blank", { method: "PUT" })).json();
const ws = new WebSocket(tgt.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const pend = new Map(); const reqs = new Map(); const events = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } else events.push(d); onEv(d); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const hasKey = (s) => !!s && s.includes(KEY);
function onEv(d) {
  if (d.method === "Network.requestWillBeSent") { const r = d.params.request; reqs.set(d.params.requestId, { url: r.url, method: r.method, key: hasKey(JSON.stringify(r.headers)) || hasKey(r.postData) || hasKey(r.url) }); }
  if (d.method === "Network.requestWillBeSentExtraInfo") { const x = reqs.get(d.params.requestId) || { url: "?" }; x.key = x.key || hasKey(JSON.stringify(d.params.headers)); reqs.set(d.params.requestId, x); }
  if (d.method === "Network.webSocketFrameSent") { if (hasKey(d.params.response?.payloadData)) reqs.set("ws" + Math.random(), { url: "websocket", key: true }); }
}
await send("Network.enable", { maxPostDataSize: 1e7 }); await send("Page.enable"); await send("Runtime.enable");
const ev = async (expr) => (await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
await send("Page.navigate", { url: "https://beam.warheatmap.com/?byok=" + Date.now() }); await sleep(4000);
await ev(`(()=>{sessionStorage.setItem("nsweb-byok-tab-key",${JSON.stringify(KEY)});sessionStorage.setItem("nsweb-byok-key",${JSON.stringify(KEY)});sessionStorage.setItem("nsweb-byok-model",${JSON.stringify(MODEL)});sessionStorage.setItem("nsweb-byok-router",${JSON.stringify(ROUTER)});return 1})()`);
await send("Page.reload", { ignoreCache: true }); await sleep(6000);
for (const p of PROMPTS) {
  const before = await ev(`document.querySelectorAll(".ns-msg.bot").length`);
  await ev(`(()=>{const i=[...document.querySelectorAll("input,textarea")].find(e=>/request/i.test(e.placeholder||""));i.focus();i.value=${JSON.stringify(p)};i.dispatchEvent(new Event("input",{bubbles:true}));i.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}));return 1})()`);
  for (let t = 0; t < 110; t++) {
    await sleep(1000);
    // Approve a consent card for the listed partner only (the visitor's click).
    await ev(`(()=>{const b=[...document.querySelectorAll("button")].find(x=>/^(allow|continue|yes, ?allow|allow once|connect)/i.test(x.textContent.trim())&&/mesh/i.test(x.closest("[class]")?.textContent||""));if(b){b.click();return "clicked"}return ""})()`);
    const busy = await ev(`!!document.querySelector(".ns-turn-status.busy, .busy")`);
    const n = await ev(`document.querySelectorAll(".ns-msg.bot").length`);
    if (n > before && !busy && t > 5) break;
  }
  const last = await ev(`(()=>{const a=document.querySelectorAll(".ns-msg.bot");return a.length?a[a.length-1].innerText.slice(0,900):""})()`);
  console.log("PROMPT:", p); console.log("REPLY:", (last || "").replace(KEY, "[KEY]"));
}
const badge = await ev(`document.querySelector(".ns-llmbadge")?.textContent||""`);
console.log("BADGE:", badge);
const byHost = {}; for (const r of reqs.values()) { let h; try { h = new URL(r.url).host; } catch { h = r.url; } byHost[h] ||= { n: 0, withKey: 0 }; byHost[h].n++; if (r.key) byHost[h].withKey++; }
console.log("HOSTS:", JSON.stringify(byHost, null, 1));
const leak = Object.entries(byHost).filter(([h, v]) => v.withKey && h !== "openrouter.ai");
console.log(leak.length ? "KEY LEFT FOR: " + leak.map(x => x[0]).join(", ") : "KEY SENT ONLY TO: openrouter.ai (" + (byHost["openrouter.ai"]?.withKey || 0) + " requests)");
ws.close(); chrome.kill();
