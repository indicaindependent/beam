// WarHeatMap Beam: simulated MeshCore mesh, so anyone can try Beam without a radio.
// Nodes on a line of hills: the gateway (your browser), repeaters, and listeners.
// A packet hops gateway -> repeaters -> listeners with per-hop delay and loss,
// and the EU 1% / US airtime budget is applied before every send.

export const PROFILES = {
  us915: { label: "US 915 MHz", maxAirtimeMsPerHour: 360000 },   // generous; dwell rules differ, modelled as 10%
  eu868: { label: "EU 868 MHz", maxAirtimeMsPerHour: 36000 },    // 1% duty cycle
};

/** LoRa time-on-air estimate (SF10/BW250/CR4-5, MeshCore-like defaults; an estimate, not a measurement). */
export function airtimeMs(bytes) {
  const sf = 10, bw = 250000, cr = 1, pre = 8, ldro = 0, crc = 1, ih = 0;
  const tsym = (2 ** sf) / bw * 1000;
  const payloadSym = 8 + Math.max(Math.ceil((8 * (bytes + 16) - 4 * sf + 28 + 16 * crc - 20 * ih) / (4 * (sf - 2 * ldro))) * (cr + 4), 0);
  return Math.round((pre + 4.25) * tsym + payloadSym * tsym);
}

export class SimMesh {
  constructor({ profile = "us915", seed = 7, loss = 0.08 } = {}) {
    this.profile = PROFILES[profile] ? profile : "us915";
    this.loss = loss;
    this.rand = mulberry32(seed);
    this.nodes = [
      { id: "gw", name: "Your gateway", role: "gateway", x: 0 },
      { id: "r1", name: "Hill repeater", role: "repeater", x: 1 },
      { id: "r2", name: "Rooftop repeater", role: "repeater", x: 2 },
      { id: "l1", name: "Listener: village", role: "listener", x: 2 },
      { id: "l2", name: "Listener: farm", role: "listener", x: 3 },
      { id: "l3", name: "Listener: school bus", role: "listener", x: 1 },
    ];
    this.inboxes = Object.fromEntries(this.nodes.map(n => [n.id, []]));
    this.airtimeLog = [];
    this.events = [];
  }
  airtimeUsedLastHour(now = Date.now()) {
    this.airtimeLog = this.airtimeLog.filter(e => now - e.t < 3600000);
    return this.airtimeLog.reduce((s, e) => s + e.ms, 0);
  }
  budget(now = Date.now()) {
    const max = PROFILES[this.profile].maxAirtimeMsPerHour;
    const used = this.airtimeUsedLastHour(now);
    return { profile: this.profile, label: PROFILES[this.profile].label, usedMs: used, maxMs: max, leftMs: Math.max(0, max - used) };
  }
  /** Broadcast one line on #beam. Returns a delivery report (who heard it, after how many hops). */
  broadcast(text, now = Date.now()) {
    const bytes = new TextEncoder().encode(text).length;
    const ms = airtimeMs(bytes);
    const b = this.budget(now);
    if (ms > b.leftMs) return { ok: false, reason: `airtime budget for ${b.label} used up; try again later`, airtimeMs: ms };
    this.airtimeLog.push({ t: now, ms });
    const heard = [];
    const reached = new Set(["gw"]);
    // flood: each hop reaches nodes within 1 unit of an already-reached repeater/gateway
    for (let hop = 1; hop <= 4; hop++) {
      const senders = this.nodes.filter(n => reached.has(n.id) && n.role !== "listener");
      for (const n of this.nodes) {
        if (reached.has(n.id)) continue;
        if (senders.some(s => Math.abs(s.x - n.x) <= 1) && this.rand() > this.loss) {
          reached.add(n.id);
          const at = now + hop * (ms + 400);
          this.inboxes[n.id].push({ text, at, hops: hop });
          if (n.role === "listener") heard.push({ node: n.name, hops: hop, delayMs: at - now });
        }
      }
    }
    const report = { ok: true, bytes, airtimeMs: ms, heard, missed: this.nodes.filter(n => n.role === "listener" && !reached.has(n.id)).map(n => n.name) };
    this.events.push({ t: now, kind: "broadcast", text, report });
    return report;
  }
  /** A listener sends a pull request like "?A91F" (this transmits; off by default in Beam). */
  listenerPull(nodeId, code, now = Date.now()) {
    const msg = { from: nodeId, text: `?${code}`, at: now };
    this.inboxes.gw.push(msg);
    return msg;
  }
  gatewayInbox() { return this.inboxes.gw.slice(-50); }
}

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
