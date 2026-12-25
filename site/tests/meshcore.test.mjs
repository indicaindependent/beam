import { test } from "node:test";
import assert from "node:assert/strict";
import * as M from "../js/meshcore-serial.js";
test("app->radio frame header is '<' + uint16 LE length", () => {
  const f = M.frame(Uint8Array.of(22, 3)); assert.deepEqual([...f], [0x3c, 2, 0, 22, 3]);
});
test("send channel text matches meshcore.js byte layout", () => {
  const p = M.sendChannelText(2, "Hi", 0x01020304);
  assert.deepEqual([...p], [3, 0, 2, 4, 3, 2, 1, 72, 105]);
});
test("set channel is 50 bytes: code, idx, 32-byte name, 16-byte key", async () => {
  const k = await M.hashtagKey(); assert.equal(k.length, 16);
  const p = M.setChannel(1, "#beam", k); assert.equal(p.length, 50); assert.equal(p[0], 32); assert.equal(p[1], 1);
  assert.equal(new TextDecoder().decode(p.slice(2, 7)), "#beam"); assert.equal(p[7], 0); assert.deepEqual([...p.slice(34)], [...k]);
});
test("frame reader splits a stream across chunks and skips junk", () => {
  const r = new M.FrameReader();
  assert.deepEqual(r.push([0x00, 0x3e, 3]), []);
  const out = r.push([0, 18, 1, 0, 0x3e, 1, 0, 0]);
  assert.equal(out.length, 2); assert.deepEqual([...out[0]], [18, 1, 0]); assert.deepEqual([...out[1]], [0]);
});
test("parses a V3 channel message", () => {
  const t = new TextEncoder().encode("X1 Test | V0");
  const p = new Uint8Array(11 + t.length); p.set([17, 8, 0, 0, 1, 2, 0, 0x10, 0, 0, 0], 0); p.set(t, 11);
  const m = M.parse(p); assert.equal(m.code, M.RESP.CHANNEL_MSG); assert.equal(m.idx, 1); assert.equal(m.hops, 2); assert.equal(m.ts, 16); assert.equal(m.text, "X1 Test | V0"); assert.equal(m.snr, 2);
});
