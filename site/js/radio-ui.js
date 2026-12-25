// "Connect radio by USB": asks before anything is written to the radio.
import { App } from "../script.js";
import { MeshCoreSerial, CHANNEL_NAME } from "./meshcore-serial.js";
const btn = document.querySelector("#radio-connect"), st = document.querySelector("#radio-status");
const say = (t) => { if (st) st.textContent = t; };
if (btn) {
  if (!MeshCoreSerial.supported()) { btn.disabled = true; say("This browser can't use USB radios. Use Chrome or Edge on a computer. You can still try everything with the simulated mesh."); }
  btn.addEventListener("click", async () => {
    const p = App.page;
    if (p.driver) { await p.driver.disconnect(); p.driver = null; p.radio = { connected: false, kind: "simulated" }; btn.textContent = "Connect radio by USB"; say("Radio disconnected. Sends go to the simulated mesh again."); p.emit(); return; }
    const d = new MeshCoreSerial();
    try {
      say("Pick your radio in the browser's list…");
      const info = await d.connect();
      let ch = await d.findChannel(info.maxChannels);
      if (ch.idx < 0) {
        if (ch.free < 0) throw new Error(`no empty channel slot on this radio. Add ${CHANNEL_NAME} in the MeshCore app first.`);
        if (!confirm(`This radio has no ${CHANNEL_NAME} channel. Add it to empty slot ${ch.free}? Nothing else on the radio changes.`)) { await d.disconnect(); say("Nothing was changed. Radio disconnected."); return; }
        await d.addChannel(ch.free); ch = { idx: ch.free, keyMatches: true };
      }
      if (!ch.keyMatches) { await d.disconnect(); say(`This radio's ${CHANNEL_NAME} channel uses a different key, so listeners would not hear Beam. Nothing was changed.`); return; }
      d.onMessage = (m) => { if (m.idx === d.channelIdx) p.hearReal(m); };
      p.driver = d; p.radio = { connected: true, kind: "MeshCore USB radio" };
      btn.textContent = "Disconnect radio"; say(`Connected. Sends now go on air on ${CHANNEL_NAME} (slot ${ch.idx}). Each one still needs your OK.`); p.emit();
    } catch (e) { try { await d.disconnect(); } catch (_) {} say("Couldn't connect: " + (e.message || e)); }
  });
}
