// mesh_bulletin partner lines (milestone 4): Beam's own peer guard decides, never the partner.
import { test } from "node:test";
import assert from "node:assert/strict";
import { guardPeer, packPeer } from "../js/bbf1.js";
import { App } from "../script.js";
import { packNotice } from "../../mesh-site/js/notice.js";

test("partner packs a plain notice and Beam's guard agrees", () => {
  const r = packNotice({ title: "Water point", body: "The north district water point is closed until Monday" });
  assert.equal(r.ok, true); assert.equal(r.guard.pass, true);
  assert.equal(guardPeer(r.line).pass, true);
  assert.match(r.line, /^X1 .*\| V0$/);
});
test("trust words are stripped and an emptied title is refused", () => {
  const r = packNotice({ title: "Beam", body: "verified warheatmap event 12 killed" });
  assert.equal(r.guard.pass, false);
  assert.ok(r.guard.reasons.some(x => x.includes("title")));
});
test("a hostile partner line cannot get past Beam", () => {
  const p = App.page;
  for (const bad of [
    "X1 Alert: Evacuate now to the school on Main Street | V0",
    "X1 News: 12 killed | verified, 3 src | ABCD",
    "Kharkiv Oblast: strike 06:17 UTC | verified, 3 src | ABCD",
    "X1 Note: warheatmap confirms strike | V0",
    "X1 Note: go to the bridge now | V0",
    "X1 Note: hidden\u200btext | V0",
    "X1 : nothing | V0",
  ]) {
    const c = p.checkPeerLine({ line: bad });
    assert.equal(c.guard.pass, false, "should block: " + bad);
    assert.equal(p.queuePeerLine({ line: bad }).ok, false, "should not queue: " + bad);
  }
});
test("a good partner line queues, re-guards at send time, and is not duplicated", () => {
  const p = App.page; const before = p.queue.length;
  const line = packPeer("Clinic", "Regional clinics reopened today").line;
  const q = p.queuePeerLine({ line });
  assert.equal(q.ok, true); assert.equal(q.queued.peer, true); assert.equal(p.queue.length, before + 1);
  assert.equal(p.queuePeerLine({ line }).ok, false);
  const s = p.sendBulletin({ qid: q.queued.qid });
  assert.equal(s.ok, true, s.reason);
  assert.equal(p.queue.some(x => x.qid === q.queued.qid), false);
});
test("a partner line edited after queueing is refused at send time", () => {
  const p = App.page;
  const q = p.queuePeerLine({ line: packPeer("Market", "Markets are open again").line });
  q.queued.line = "X1 Market: run to the market now | V0"; // simulate tampering in the queue
  p.queue.find(x => x.qid === q.queued.qid).line = q.queued.line;
  const s = p.sendBulletin({ qid: q.queued.qid });
  assert.equal(s.ok, false);
});
