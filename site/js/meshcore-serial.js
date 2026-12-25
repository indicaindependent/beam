// MeshCore companion radio over Web Serial (USB). Protocol from meshcore-dev/meshcore.js (MIT) and
// docs.meshcore.io/companion_protocol: app->radio frames start '<' (0x3c) + uint16 LE length,
// radio->app frames start '>' (0x3e). All integers little-endian, strings UTF-8.
// Beam only ever sends one thing: a plain text message on the #beam channel, after the guard passes
// and the person has said yes. It never changes radio settings, keys, contacts or position.

export const CMD = { APP_START: 1, SEND_CHANNEL_TXT: 3, SYNC_NEXT: 10, DEVICE_QUERY: 22, GET_CHANNEL: 31, SET_CHANNEL: 32 };
export const RESP = { OK: 0, ERR: 1, SELF_INFO: 5, CHANNEL_MSG: 8, NO_MORE: 10, DEVICE_INFO: 13, CHANNEL_MSG_V3: 17, CHANNEL_INFO: 18, MSG_WAITING: 0x83 };
export const CHANNEL_NAME = "#beam";
const enc = new TextEncoder(), dec = new TextDecoder();

export function frame(payload) {
  const out = new Uint8Array(3 + payload.length);
  out[0] = 0x3c; out[1] = payload.length & 0xff; out[2] = payload.length >> 8; out.set(payload, 3);
  return out;
}
export function appStart(name = "WarHeatMap Beam") { const n = enc.encode(name); const p = new Uint8Array(8 + n.length); p[0] = CMD.APP_START; p[1] = 1; p.set(n, 8); return p; }
export function deviceQuery() { return Uint8Array.of(CMD.DEVICE_QUERY, 3); }
export function getChannel(i) { return Uint8Array.of(CMD.GET_CHANNEL, i); }
export function setChannel(i, name, secret) {
  if (secret.length !== 16) throw new Error("channel key must be 16 bytes");
  const p = new Uint8Array(50); p[0] = CMD.SET_CHANNEL; p[1] = i; p.set(enc.encode(name).slice(0, 31), 2); p.set(secret, 34); return p;
}
export function sendChannelText(i, text, nowSec = Math.floor(Date.now() / 1000)) {
  const t = enc.encode(text); const p = new Uint8Array(7 + t.length);
  p[0] = CMD.SEND_CHANNEL_TXT; p[1] = 0 /* plain */; p[2] = i;
  p[3] = nowSec & 0xff; p[4] = (nowSec >>> 8) & 0xff; p[5] = (nowSec >>> 16) & 0xff; p[6] = (nowSec >>> 24) & 0xff;
  p.set(t, 7); return p;
}
export function syncNext() { return Uint8Array.of(CMD.SYNC_NEXT); }
/** Hashtag channel key: first 16 bytes of SHA-256 of the name, the MeshCore hashtag convention. Checked on hardware in milestone 3. */
export async function hashtagKey(name = CHANNEL_NAME) { return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(name))).slice(0, 16); }

/** Splits a byte stream into radio->app frames. Feed it chunks; it returns complete payloads. */
export class FrameReader {
  constructor() { this.buf = []; }
  push(chunk) {
    const out = []; this.buf.push(...chunk);
    while (this.buf.length >= 3) {
      if (this.buf[0] !== 0x3e && this.buf[0] !== 0x3c) { this.buf.shift(); continue; }
      const len = this.buf[1] | (this.buf[2] << 8);
      if (!len) { this.buf.shift(); continue; }
      if (this.buf.length < 3 + len) break;
      out.push(Uint8Array.from(this.buf.slice(3, 3 + len))); this.buf = this.buf.slice(3 + len);
    }
    return out;
  }
}
function cstr(b) { const z = b.indexOf(0); return dec.decode(z < 0 ? b : b.slice(0, z)); }
export function parse(p) {
  const code = p[0], v = new DataView(p.buffer, p.byteOffset, p.byteLength);
  if (code === RESP.CHANNEL_INFO) return { code, idx: p[1], name: cstr(p.slice(2, 34)), secret: p.slice(34, 50) };
  if (code === RESP.DEVICE_INFO) return { code, firmwareVer: v.getInt8(1), maxChannels: p.length > 3 ? p[3] : 0 };
  if (code === RESP.CHANNEL_MSG || code === RESP.CHANNEL_MSG_V3) {
    let o = 1; let snr = null; if (code === RESP.CHANNEL_MSG_V3) { snr = v.getInt8(1) / 4; o = 4; }
    return { code: RESP.CHANNEL_MSG, idx: p[o], hops: p[o + 1], ts: v.getUint32(o + 3, true), text: dec.decode(p.slice(o + 7)), snr };
  }
  return { code };
}

/** One USB radio. Every method waits for the radio's answer, one command at a time (5 s timeout). */
export class MeshCoreSerial {
  constructor() { this.port = null; this.reader = null; this.fr = new FrameReader(); this.waiters = []; this.onMessage = null; this.channelIdx = -1; this.lastSendAt = 0; }
  static supported() { return typeof navigator !== "undefined" && "serial" in navigator; }
  async connect() {
    this.port = await navigator.serial.requestPort({ filters: [] });
    await this.port.open({ baudRate: 115200 });
    this.reader = this.port.readable.getReader(); this._loop();
    await this._ask(appStart(), [RESP.SELF_INFO]);
    const info = await this._ask(deviceQuery(), [RESP.DEVICE_INFO]);
    return { firmwareVer: info.firmwareVer, maxChannels: info.maxChannels || 8 };
  }
  /** Find the #beam slot. Returns {idx, keyMatches} or {idx:-1, free} where free is the first empty slot. */
  async findChannel(maxChannels) {
    const key = await hashtagKey(); let free = -1;
    for (let i = 0; i < maxChannels; i++) {
      let c; try { c = await this._ask(getChannel(i), [RESP.CHANNEL_INFO, RESP.ERR]); } catch (_) { break; }
      if (c.code !== RESP.CHANNEL_INFO) break;
      if (c.name.toLowerCase() === CHANNEL_NAME) { this.channelIdx = i; return { idx: i, keyMatches: c.secret.every((b, j) => b === key[j]) }; }
      if (!c.name && free < 0 && i > 0) free = i;
    }
    return { idx: -1, free };
  }
  /** Only after the person agrees: write #beam into an empty slot. */
  async addChannel(idx) {
    const r = await this._ask(setChannel(idx, CHANNEL_NAME, await hashtagKey()), [RESP.OK, RESP.ERR]);
    if (r.code !== RESP.OK) throw new Error("the radio refused to add the #beam channel");
    this.channelIdx = idx;
  }
  async send(line) {
    if (this.channelIdx < 0) throw new Error("no #beam channel on this radio");
    if (enc.encode(line).length > 140) throw new Error("line is over 140 bytes");
    const wait = 30000 - (Date.now() - this.lastSendAt);
    if (wait > 0) throw new Error(`wait ${Math.ceil(wait / 1000)} s between radio sends (shared airtime)`);
    const r = await this._ask(sendChannelText(this.channelIdx, line), [RESP.OK, RESP.ERR, 6]);
    if (r.code === RESP.ERR) throw new Error("the radio refused the message");
    this.lastSendAt = Date.now(); return { ok: true };
  }
  async disconnect() { try { await this.reader.cancel(); } catch (_) {} try { this.reader.releaseLock(); } catch (_) {} try { await this.port.close(); } catch (_) {} this.port = null; }
  async _write(p) { const w = this.port.writable.getWriter(); try { await w.write(frame(p)); } finally { w.releaseLock(); } }
  _ask(p, codes, ms = 5000) {
    const run = async () => {
      const got = new Promise((res, rej) => { const t = setTimeout(() => { this.waiters = this.waiters.filter(x => x !== w); rej(new Error("the radio did not answer")); }, ms); const w = { codes, res: (m) => { clearTimeout(t); res(m); } }; this.waiters.push(w); });
      await this._write(p); return got;
    };
    this.chain = (this.chain || Promise.resolve()).then(run, run); return this.chain;
  }
  async _loop() {
    try {
      for (;;) {
        const { value, done } = await this.reader.read(); if (done) break;
        for (const p of this.fr.push(value)) {
          const m = parse(p);
          if (m.code === RESP.MSG_WAITING) { this._ask(syncNext(), [RESP.CHANNEL_MSG_V3, RESP.CHANNEL_MSG, RESP.NO_MORE, 7, 16]).catch(() => {}); continue; }
          if (m.code === RESP.CHANNEL_MSG && this.onMessage) this.onMessage(m);
          const w = this.waiters.find(x => x.codes.includes(p[0])); if (w) { this.waiters = this.waiters.filter(x => x !== w); w.res(m); }
        }
      }
    } catch (_) { /* unplugged */ }
  }
}
