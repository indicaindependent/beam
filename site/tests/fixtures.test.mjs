// Interop check 7: four fixture networks, each run through the UNMODIFIED agentic-web runtime code
// this site ships (runtime/). Nothing here is mocked: these are the functions the runtime calls.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AgentNetwork, validateNetwork } from "../runtime/kernel.js";
import { RemoteRegistry } from "../runtime/remote.js";
import { consumeRemoteBudget, consumeAgentBudget } from "../runtime/runner.js";
import { manifestAllowsPeer } from "../runtime/engine.js";
const fx = (f) => JSON.parse(readFileSync(new URL(`../conformance/fixtures/${f}`, import.meta.url)));

test("fixture INVALID: the runtime refuses a network that names a missing tool", () => {
  const { errors } = validateNetwork(new AgentNetwork(fx("invalid.network.json"), "invalid"));
  assert.ok(errors.length > 0, "expected validation errors");
  assert.ok(errors.some(e => e.includes("ghost_agent_that_does_not_exist")), errors.join(" | "));
});
test("control: Beam's real network validates with no errors", () => {
  const net = JSON.parse(readFileSync(new URL("../beam.network.json", import.meta.url)));
  assert.deepEqual(validateNetwork(new AgentNetwork(net, "beam")).errors, []);
});
test("fixture CYCLE: a partner calling Beam back is stopped before the call", () => {
  const f = fx("cycle.json"); const reg = new RemoteRegistry();
  const chain = f.chain.map(([o, n]) => reg.cacheKey(o, n));
  assert.throws(() => reg.checkCycle(chain, ...f.next), (e) => e.code === "COMPOSITION_CYCLE");
  assert.doesNotThrow(() => reg.checkCycle(chain.slice(0, 1), "https://mesh.warheatmap.com/", "mesh_bulletin"), "control: a first call to the partner is fine");
});
test("fixture OVER BUDGET: partner calls, repeat calls, agent calls and the deadline all stop", () => {
  const f = fx("over-budget.json"); const now = 1_000_000;
  const c = { ...f.composition, peerCalls: new Map(), deadline: now + 90_000 };
  assert.equal(consumeRemoteBudget(c, f.partner, now), null);
  assert.match(consumeRemoteBudget(c, f.partner, now), /already consulted/);
  assert.equal(consumeRemoteBudget(c, "https://other.example/::x", now), null);
  assert.match(consumeRemoteBudget(c, "https://third.example/::y", now), /per-query limit of 2/);
  for (let i = 0; i < 3; i++) assert.equal(consumeAgentBudget(c, now), null);
  assert.match(consumeAgentBudget(c, now), /per-query limit of 3 agent/);
  const late = { ...f.composition, peerCalls: new Map(), deadline: now };
  assert.match(consumeAgentBudget(late, now), /90-second/);
  assert.match(consumeRemoteBudget(late, f.partner, now), /deadline/);
});
test("fixture DENIED ORIGIN: Beam's real manifest refuses everything but its one partner", () => {
  const f = fx("denied-origin.json");
  const manifest = JSON.parse(readFileSync(new URL("../agent-manifest.json", import.meta.url)));
  for (const u of f.refused) assert.equal(manifestAllowsPeer(u, manifest), false, u);
  for (const u of f.allowed) assert.equal(manifestAllowsPeer(u, manifest), true, u);
  for (const u of f.open_policy_refused) assert.equal(manifestAllowsPeer(u, f.open_policy_manifest), false, u);
  assert.equal(manifestAllowsPeer("https://fine.example", f.open_policy_manifest), true, "control: open policy allows an undenied https site");
});
